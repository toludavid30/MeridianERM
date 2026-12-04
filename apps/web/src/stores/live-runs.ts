import { create } from 'zustand'
import type { RunErrorCode, RunProgressEvent } from '../types'

export const LIVE_TRACE_CAP = 200

export interface LiveTracePoint {
  iterationsDone: number
  meanLoss: number
  var95: number
}

export interface LiveRunSnapshot {
  progress: RunProgressEvent
  trace: LiveTracePoint[]
}

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'open'
  | 'reconnecting'
  | 'closed'

export interface LiveRunsState {
  runs: Record<string, LiveRunSnapshot>
  failures: Record<string, RunErrorCode>
  connection: LiveConnectionState
  malformedFrames: number
  setConnection: (connection: LiveConnectionState) => void
  applyProgress: (event: RunProgressEvent) => void
  setFailure: (runId: string, errorCode: RunErrorCode) => void
  clearRun: (runId: string) => void
  clearFailure: (runId: string) => void
  recordMalformedFrame: () => void
  reset: () => void
}

export function downsampleTrace(
  trace: LiveTracePoint[],
  point: LiveTracePoint,
): LiveTracePoint[] {
  const next = [...trace, point]
  if (next.length <= LIVE_TRACE_CAP) return next

  // Halve the older points so the trace keeps its full time range at ~200 points.
  return next.filter(
    (_, index) => index % 2 === 0 || index === next.length - 1,
  )
}

export const useLiveRunsStore = create<LiveRunsState>()((set) => ({
  runs: {},
  failures: {},
  connection: 'idle',
  malformedFrames: 0,
  setConnection: (connection) => set({ connection }),
  applyProgress: (event) =>
    set((state) => {
      const current = state.runs[event.runId]
      return {
        runs: {
          ...state.runs,
          [event.runId]: {
            progress: event,
            trace: downsampleTrace(current?.trace ?? [], {
              iterationsDone: event.iterationsDone,
              meanLoss: event.partial.meanLoss,
              var95: event.partial.var95,
            }),
          },
        },
      }
    }),
  setFailure: (runId, errorCode) =>
    set((state) => ({
      failures: { ...state.failures, [runId]: errorCode },
    })),
  clearRun: (runId) =>
    set((state) => ({
      runs: Object.fromEntries(
        Object.entries(state.runs).filter(([id]) => id !== runId),
      ),
    })),
  clearFailure: (runId) =>
    set((state) => ({
      failures: Object.fromEntries(
        Object.entries(state.failures).filter(([id]) => id !== runId),
      ),
    })),
  recordMalformedFrame: () =>
    set((state) => ({ malformedFrames: state.malformedFrames + 1 })),
  reset: () =>
    set({ runs: {}, failures: {}, connection: 'idle', malformedFrames: 0 }),
}))
