import {
  CompareRunsResponseSchema,
  RunListResponseSchema,
  RunResponseSchema,
  RunResultsResponseSchema,
} from '@meridian/contracts'
import { useQuery } from '@tanstack/react-query'
import type { RunResponse } from '../types'
import { apiGet, seg } from './api-client'
import { RESULTS_STALE_TIME, queryKeys } from './query-keys'

// Results and the run document are immutable once complete, so they never go
// stale within a session (T10: results queries use staleTime Infinity).
const BASELINE_LIST_LIMIT = 25
const RUN_PICKER_LIMIT = 100

function timestampOf(run: RunResponse): number {
  const parsed = Date.parse(run.createdAt)
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Latest template baseline for `/overview` without a `:runId`.
 *
 * The contract marks template runs with `isTemplate`; when the gateway does not
 * send it yet, the newest completed run the caller can see is the best available
 * baseline (a fresh demo user can only see template runs). No ID is invented:
 * the caller gets `null` and shows an empty state.
 */
export function pickLatestBaselineRun(
  runs: readonly RunResponse[],
): RunResponse | null {
  const sorted = [...runs].sort((a, b) => timestampOf(b) - timestampOf(a))
  return sorted.find((run) => run.isTemplate === true) ?? sorted[0] ?? null
}

export function useRun(
  userId: string | null,
  runId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: userId
      ? queryKeys.run(userId, runId)
      : (['runs', 'unauthenticated', runId] as const),
    queryFn: ({ signal }) =>
      apiGet(`/runs/${seg(runId)}`, RunResponseSchema, { signal }),
    // RequireAuth guarantees a user; disabled keeps the key scoped when it isn't.
    enabled: userId !== null && enabled,
    staleTime: RESULTS_STALE_TIME,
  })
}

export function useRunResults(
  userId: string | null,
  runId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: userId
      ? queryKeys.results(userId, runId)
      : (['results', 'unauthenticated', runId] as const),
    queryFn: ({ signal }) =>
      apiGet(`/runs/${seg(runId)}/results`, RunResultsResponseSchema, { signal }),
    enabled: userId !== null && enabled,
    staleTime: RESULTS_STALE_TIME,
  })
}

export function useCompletedRuns(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: userId
      ? queryKeys.runs(userId, {
          status: 'completed',
          limit: BASELINE_LIST_LIMIT,
        })
      : (['runs', 'unauthenticated'] as const),
    queryFn: ({ signal }) =>
      apiGet('/runs', RunListResponseSchema, {
        query: { status: 'completed', limit: BASELINE_LIST_LIMIT },
        signal,
      }),
    enabled: userId !== null && enabled,
    staleTime: RESULTS_STALE_TIME,
  })
}

export function useRuns(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: userId
      ? queryKeys.runs(userId, { limit: RUN_PICKER_LIMIT })
      : (['runs', 'unauthenticated', 'picker'] as const),
    queryFn: ({ signal }) =>
      apiGet('/runs', RunListResponseSchema, {
        query: { limit: RUN_PICKER_LIMIT },
        signal,
      }),
    enabled: userId !== null && enabled,
    staleTime: 30_000,
  })
}

export function useCompareRuns(
  userId: string | null,
  ids: readonly string[],
  enabled = true,
) {
  const query = ids.join(',')
  return useQuery({
    queryKey: userId
      ? queryKeys.compare(userId, ids)
      : (['compare', 'unauthenticated', ...ids] as const),
    queryFn: ({ signal }) =>
      apiGet('/runs/compare', CompareRunsResponseSchema, {
        query: { ids: query },
        signal,
      }),
    enabled: userId !== null && enabled && ids.length >= 2 && ids.length <= 3,
    staleTime: RESULTS_STALE_TIME,
  })
}
