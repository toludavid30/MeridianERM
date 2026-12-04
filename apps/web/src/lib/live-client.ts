import {
  EngineEventSchema,
  RunResponseSchema,
  RunResultsResponseSchema,
  WsTicketRequestSchema,
  WsTicketResponseSchema,
} from '@meridian/contracts'
import type { QueryClient } from '@tanstack/react-query'
import { queryClient } from '../app/query-client'
import { useAuthStore } from '../stores/auth'
import { useLiveRunsStore } from '../stores/live-runs'
import type { EngineEvent, RunResponse, RunStatus } from '../types'
import { apiGet, apiPost, seg } from './api-client'
import { queryKeys, RESULTS_STALE_TIME } from './query-keys'

export const MAX_FRAME_BYTES = 16 * 1024
export const RECONNECT_MIN_MS = 500
export const RECONNECT_MAX_MS = 8_000
export const SILENCE_TIMEOUT_MS = 60_000
export const FALLBACK_POLL_MS = 2_000

const ACTIVE_STATUSES: ReadonlySet<RunStatus> = new Set([
  'queued',
  'running',
  'cancelling',
])

function isActive(status: RunStatus | undefined): boolean {
  return status !== undefined && ACTIVE_STATUSES.has(status)
}

function isTerminal(status: RunStatus | undefined): boolean {
  return (
    status === 'completed' || status === 'failed' || status === 'cancelled'
  )
}

export function wsOrigin(
  location: Pick<Location, 'protocol' | 'host'> = window.location,
): string {
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${scheme}//${location.host}`
}

export function reconnectDelay(attempt: number): number {
  const base = Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** attempt)
  return Math.min(RECONNECT_MAX_MS, Math.round(base * (1 + Math.random() * 0.5)))
}

export interface LiveClientOptions {
  queryClient?: QueryClient
  webSocketFactory?: (url: string) => WebSocket
}

export class LiveClient {
  private readonly client: QueryClient
  private readonly socketFactory: (url: string) => WebSocket
  private socket: WebSocket | null = null
  private running = false
  private connecting = false
  private reconnectAttempt = 0
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private silenceTimer: ReturnType<typeof setTimeout> | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private readonly registered = new Set<string>()
  private readonly statuses = new Map<string, RunStatus>()
  private readonly lastSeq = new Map<string, number>()

  constructor(options: LiveClientOptions = {}) {
    this.client = options.queryClient ?? queryClient
    this.socketFactory = options.webSocketFactory ?? ((url) => new WebSocket(url))
  }

  start(): void {
    if (this.running) return
    this.running = true
    this.reconnectAttempt = 0
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
    void this.connect()
  }

  stop(): void {
    this.running = false
    this.clearReconnectTimer()
    this.stopSilenceWatchdog()
    this.stopPolling()
    this.registered.clear()
    this.statuses.clear()
    this.lastSeq.clear()
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)

    const socket = this.socket
    this.socket = null
    if (socket) {
      socket.onopen = null
      socket.onmessage = null
      socket.onclose = null
      socket.onerror = null
      socket.close()
    }
    this.setConnection('closed')
  }

  registerRun(runId: string, status: RunStatus = 'queued'): void {
    this.registered.add(runId)
    this.statuses.set(runId, status)
    if (isTerminal(status)) useLiveRunsStore.getState().clearRun(runId)
    this.syncPolling()
  }

  unregisterRun(runId: string): void {
    this.registered.delete(runId)
    this.statuses.delete(runId)
    this.lastSeq.delete(runId)
    useLiveRunsStore.getState().clearRun(runId)
    useLiveRunsStore.getState().clearFailure(runId)
    this.syncPolling()
  }

  private async connect(): Promise<void> {
    if (!this.running || this.connecting) return
    this.connecting = true
    this.setConnection(
      this.reconnectAttempt === 0 ? 'connecting' : 'reconnecting',
    )

    try {
      // A ticket is single-use: request it here and pass it straight to the URL.
      const { ticket } = await apiPost(
        '/ws-ticket',
        WsTicketRequestSchema,
        {},
        WsTicketResponseSchema,
      )
      if (!this.running) return
      this.openSocket(ticket)
    } catch {
      this.scheduleReconnect()
    } finally {
      this.connecting = false
    }
  }

  private openSocket(ticket: string): void {
    const socket = this.socketFactory(
      `${wsOrigin()}/ws?ticket=${encodeURIComponent(ticket)}`,
    )
    this.socket = socket

    socket.onopen = () => {
      if (this.socket !== socket) return
      this.reconnectAttempt = 0
      this.setConnection('open')
      this.startSilenceWatchdog()
      this.stopPolling()
      void this.resync()
    }

    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      this.startSilenceWatchdog()
      this.handleFrame(event.data)
    }

    socket.onclose = () => {
      if (this.socket !== socket) return
      this.socket = null
      this.stopSilenceWatchdog()
      if (!this.running) return
      this.setConnection('reconnecting')
      this.syncPolling()
      this.scheduleReconnect()
    }

    socket.onerror = () => {
      socket.close()
    }
  }

  private scheduleReconnect(): void {
    if (!this.running || this.reconnectTimer !== null) return
    const delay = reconnectDelay(this.reconnectAttempt)
    this.reconnectAttempt += 1
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      void this.connect()
    }, delay)
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer === null) return
    clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
  }

  // shortcut: browsers cannot observe protocol pings, so 60 s of frame silence
  // is treated as a dead connection and forces a reconnect.
  private startSilenceWatchdog(): void {
    this.stopSilenceWatchdog()
    this.silenceTimer = setTimeout(() => {
      this.silenceTimer = null
      this.socket?.close()
    }, SILENCE_TIMEOUT_MS)
  }

  private stopSilenceWatchdog(): void {
    if (this.silenceTimer === null) return
    clearTimeout(this.silenceTimer)
    this.silenceTimer = null
  }

  private handleFrame(data: unknown): void {
    if (typeof data !== 'string') {
      this.recordMalformedFrame()
      return
    }

    if (new TextEncoder().encode(data).byteLength > MAX_FRAME_BYTES) {
      this.recordMalformedFrame()
      return
    }

    let payload: unknown
    try {
      payload = JSON.parse(data)
    } catch {
      this.recordMalformedFrame()
      return
    }

    const parsed = EngineEventSchema.safeParse(payload)
    if (!parsed.success) {
      this.recordMalformedFrame()
      return
    }

    this.handleEvent(parsed.data)
  }

  private handleEvent(event: EngineEvent): void {
    const { runId } = event
    if (!this.registered.has(runId)) return

    const previousSeq = this.lastSeq.get(runId)
    if (previousSeq !== undefined && event.seq <= previousSeq) return
    this.lastSeq.set(runId, event.seq)

    if (isTerminal(this.statuses.get(runId))) return

    if (event.type === 'run.progress') {
      this.statuses.set(runId, 'running')
      useLiveRunsStore.getState().applyProgress(event)
      return
    }

    if (event.type === 'run.started') {
      this.statuses.set(runId, 'running')
      return
    }

    if (event.type === 'run.completed') {
      this.finishRun(runId, 'completed')
      return
    }

    if (event.type === 'run.failed') {
      useLiveRunsStore.getState().setFailure(runId, event.errorCode)
      this.finishRun(runId, 'failed')
      return
    }

    if (event.type === 'run.cancelled') {
      this.finishRun(runId, 'cancelled')
    }
  }

  private finishRun(runId: string, status: RunStatus): void {
    this.statuses.set(runId, status)
    useLiveRunsStore.getState().clearRun(runId)
    this.syncPolling()

    const userId = useAuthStore.getState().user?.id
    if (!userId) return

    void this.client
      .invalidateQueries({ queryKey: queryKeys.run(userId, runId) })
      .catch(() => {
        // A failed refetch is surfaced by the Query cache, not the live bus.
      })

    // Failed and cancelled runs have no results payload to fetch.
    if (status !== 'completed') return

    void this.client
      .fetchQuery({
        queryKey: queryKeys.results(userId, runId),
        queryFn: () =>
          apiGet(`/runs/${seg(runId)}/results`, RunResultsResponseSchema),
        staleTime: RESULTS_STALE_TIME,
      })
      .catch(() => {
        // The failed fetch is already surfaced as a Query error state.
      })
  }

  private activeRunIds(): string[] {
    return [...this.statuses]
      .filter(([, status]) => isActive(status))
      .map(([runId]) => runId)
  }

  private async resync(): Promise<void> {
    await Promise.all(this.activeRunIds().map((runId) => this.fetchRun(runId)))
  }

  private async fetchRun(runId: string): Promise<void> {
    const userId = useAuthStore.getState().user?.id
    if (!userId) return

    try {
      const run = await this.client.fetchQuery({
        queryKey: queryKeys.run(userId, runId),
        queryFn: () => apiGet(`/runs/${seg(runId)}`, RunResponseSchema),
        staleTime: 0,
      })
      this.applyRun(run)
    } catch {
      // Leave the cached run untouched; the next poll or resync retries.
    }
  }

  private applyRun(run: RunResponse): void {
    if (!this.registered.has(run.id)) return
    if (isTerminal(run.status)) {
      this.finishRun(run.id, run.status)
      return
    }
    this.statuses.set(run.id, run.status)
  }

  private syncPolling(): void {
    const shouldPoll =
      this.running &&
      this.socket === null &&
      document.visibilityState !== 'hidden' &&
      this.activeRunIds().length > 0

    if (shouldPoll && this.pollTimer === null) {
      this.pollTimer = setInterval(() => {
        void this.pollActiveRuns()
      }, FALLBACK_POLL_MS)
      return
    }

    if (!shouldPoll) this.stopPolling()
  }

  private async pollActiveRuns(): Promise<void> {
    if (document.visibilityState === 'hidden' || this.socket !== null) {
      this.syncPolling()
      return
    }

    await Promise.all(this.activeRunIds().map((runId) => this.fetchRun(runId)))
    this.syncPolling()
  }

  private stopPolling(): void {
    if (this.pollTimer === null) return
    clearInterval(this.pollTimer)
    this.pollTimer = null
  }

  private readonly handleVisibilityChange = (): void => {
    this.syncPolling()
  }

  private setConnection(connection: 'connecting' | 'open' | 'reconnecting' | 'closed'): void {
    useLiveRunsStore.getState().setConnection(connection)
  }

  private recordMalformedFrame(): void {
    useLiveRunsStore.getState().recordMalformedFrame()
  }
}

export const liveClient = new LiveClient()
