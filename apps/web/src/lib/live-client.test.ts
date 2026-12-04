import { QueryClient } from '@tanstack/react-query'
import { waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '../stores/auth'
import {
  LIVE_TRACE_CAP,
  downsampleTrace,
  useLiveRunsStore,
} from '../stores/live-runs'
import { server } from '../test-setup'
import type { RunResponse, RunStatus } from '../types'
import {
  LiveClient,
  MAX_FRAME_BYTES,
  reconnectDelay,
  wsOrigin,
} from './live-client'

const RUN_ID = 'run-1'

class FakeWebSocket {
  static instances: FakeWebSocket[] = []

  readonly url: string
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  open(): void {
    this.onopen?.(new Event('open'))
  }

  send(data: string): void {
    this.onmessage?.(new MessageEvent('message', { data }))
  }

  close(): void {
    this.onclose?.(new Event('close') as unknown as CloseEvent)
  }
}

let ticketCount = 0
const clients: LiveClient[] = []

function createLiveClient(): {
  live: LiveClient
  sockets: FakeWebSocket[]
} {
  const sockets: FakeWebSocket[] = []
  const live = new LiveClient({
    queryClient: new QueryClient({
      defaultOptions: { queries: { retry: false } },
    }),
    webSocketFactory: (url) => {
      const socket = new FakeWebSocket(url)
      sockets.push(socket)
      return socket as unknown as WebSocket
    },
  })
  clients.push(live)
  return { live, sockets }
}

async function startAndOpen(): Promise<{
  live: LiveClient
  sockets: FakeWebSocket[]
}> {
  const { live, sockets } = createLiveClient()
  live.start()
  await waitFor(() => expect(sockets).toHaveLength(1), { timeout: 10_000 })
  lastSocket(sockets).open()
  return { live, sockets }
}

function lastSocket(sockets: FakeWebSocket[]): FakeWebSocket {
  const socket = sockets[sockets.length - 1]
  if (!socket) throw new Error('Expected a WebSocket to be created')
  return socket
}

function snapshot(runId: string) {
  return useLiveRunsStore.getState().runs[runId]
}

function progress(runId: string, seq: number, iterationsDone: number) {
  return {
    type: 'run.progress',
    runId,
    seq,
    ts: '2026-11-29T00:00:00.000Z',
    pct: Math.min(100, iterationsDone / 1000),
    iterationsDone,
    itersPerSec: 100,
    partial: { meanLoss: 10, var95: 20 },
  }
}

function completed(runId: string, seq: number) {
  return {
    type: 'run.completed',
    runId,
    seq,
    ts: '2026-11-29T00:00:00.000Z',
    mongoRunId: 'mongo-1',
    timings: { computeMs: 10, persistMs: 5 },
  }
}

function runFixture(id: string, status: RunStatus): RunResponse {
  return {
    id,
    status,
    iterations: 1000,
    seed: '1',
    scenarioVersionId: 'scenario-1',
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  }
}

beforeEach(() => {
  ticketCount = 0
  FakeWebSocket.instances = []
  useAuthStore.getState().setSession({
    token: 'token',
    user: { id: 'user-1', email: 'analyst@meridian.test', role: 'analyst' },
  })
  useLiveRunsStore.getState().reset()
  server.use(
    http.post('/api/v1/ws-ticket', () => {
      ticketCount += 1
      return HttpResponse.json({ ticket: `ticket-${ticketCount}`, expiresIn: 30 })
    }),
  )
})

afterEach(() => {
  for (const client of clients.splice(0)) client.stop()
  useAuthStore.getState().reset()
  useLiveRunsStore.getState().reset()
})

describe('LiveClient', () => {
  it('ignores duplicate and stale seq values', async () => {
    const { live, sockets } = await startAndOpen()
    live.registerRun(RUN_ID, 'running')
    const socket = lastSocket(sockets)

    socket.send(JSON.stringify(progress(RUN_ID, 2, 20)))
    expect(snapshot(RUN_ID)?.progress.iterationsDone).toBe(20)

    socket.send(JSON.stringify(progress(RUN_ID, 2, 99)))
    expect(snapshot(RUN_ID)?.progress.iterationsDone).toBe(20)

    socket.send(JSON.stringify(progress(RUN_ID, 1, 5)))
    expect(snapshot(RUN_ID)?.progress.iterationsDone).toBe(20)
  })

  it('ignores events for unregistered runs', async () => {
    const { sockets } = await startAndOpen()

    lastSocket(sockets).send(JSON.stringify(progress('other-run', 1, 10)))

    expect(useLiveRunsStore.getState().runs).toEqual({})
  })

  it('counts malformed JSON and schema-invalid frames', async () => {
    const { live, sockets } = await startAndOpen()
    live.registerRun(RUN_ID, 'running')
    const socket = lastSocket(sockets)

    socket.send('{not-json')
    socket.send(JSON.stringify({ type: 'run.progress', runId: RUN_ID }))

    expect(useLiveRunsStore.getState().malformedFrames).toBe(2)
    expect(useLiveRunsStore.getState().runs).toEqual({})
  })

  it('ignores frames larger than 16 KB', async () => {
    const { live, sockets } = await startAndOpen()
    live.registerRun(RUN_ID, 'running')

    const oversized = `${JSON.stringify(progress(RUN_ID, 1, 10))}${' '.repeat(
      MAX_FRAME_BYTES,
    )}`
    lastSocket(sockets).send(oversized)

    expect(useLiveRunsStore.getState().runs).toEqual({})
    expect(useLiveRunsStore.getState().malformedFrames).toBe(1)
  })

  it('ignores progress after a run is terminal', async () => {
    let resultsFetches = 0
    server.use(
      http.get('/api/v1/runs/:id/results', () => {
        resultsFetches += 1
        return HttpResponse.json(
          { error: { code: 'NOT_FOUND', message: 'No results.' } },
          { status: 404 },
        )
      }),
    )

    const { live, sockets } = await startAndOpen()
    live.registerRun(RUN_ID, 'running')
    const socket = lastSocket(sockets)

    socket.send(JSON.stringify(progress(RUN_ID, 1, 10)))
    expect(snapshot(RUN_ID)).toBeDefined()

    socket.send(JSON.stringify(completed(RUN_ID, 2)))
    expect(snapshot(RUN_ID)).toBeUndefined()

    socket.send(JSON.stringify(progress(RUN_ID, 3, 50)))
    expect(snapshot(RUN_ID)).toBeUndefined()

    await waitFor(() => expect(resultsFetches).toBe(1))
  })

  it('downsamples the convergence trace to about 200 points', () => {
    let trace: ReturnType<typeof downsampleTrace> = []

    for (let index = 0; index < 500; index += 1) {
      trace = downsampleTrace(trace, {
        iterationsDone: index,
        meanLoss: 1,
        var95: 2,
      })
    }

    expect(trace.length).toBeLessThanOrEqual(LIVE_TRACE_CAP)
    expect(trace[trace.length - 1]?.iterationsDone).toBe(499)
  })

  it(
    'fetches a fresh ticket and resyncs active runs on reconnect',
    async () => {
      let resyncs = 0
      server.use(
        http.get('/api/v1/runs/:id', () => {
          resyncs += 1
          return HttpResponse.json(runFixture(RUN_ID, 'running'))
        }),
      )

      const { live, sockets } = createLiveClient()
      live.registerRun(RUN_ID, 'running')
      live.start()

      await waitFor(() => expect(sockets).toHaveLength(1), { timeout: 10_000 })
      expect(ticketCount).toBe(1)
      expect(lastSocket(sockets).url).toContain('ticket=ticket-1')
      lastSocket(sockets).open()
      await waitFor(() => expect(resyncs).toBeGreaterThan(0), {
        timeout: 10_000,
      })
      expect(useLiveRunsStore.getState().connection).toBe('open')

      lastSocket(sockets).close()
      expect(useLiveRunsStore.getState().connection).toBe('reconnecting')

      await waitFor(() => expect(sockets).toHaveLength(2), { timeout: 10_000 })
      expect(ticketCount).toBe(2)
      expect(lastSocket(sockets).url).toContain('ticket=ticket-2')

      const resyncsBeforeReopen = resyncs
      lastSocket(sockets).open()
      await waitFor(() => expect(resyncs).toBeGreaterThan(resyncsBeforeReopen), {
        timeout: 10_000,
      })
      expect(useLiveRunsStore.getState().connection).toBe('open')
    },
    30_000,
  )
})

describe('live connection helpers', () => {
  it('uses wss when the page is served over https', () => {
    expect(wsOrigin({ protocol: 'https:', host: 'meridian.test' })).toBe(
      'wss://meridian.test',
    )
    expect(wsOrigin({ protocol: 'http:', host: 'localhost:5173' })).toBe(
      'ws://localhost:5173',
    )
  })

  it('keeps reconnect delays between 0.5 s and 8 s', () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const delay = reconnectDelay(attempt)
      expect(delay).toBeGreaterThanOrEqual(500)
      expect(delay).toBeLessThanOrEqual(8000)
    }
  })
})
