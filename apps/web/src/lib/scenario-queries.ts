import {
  ScenarioCloneRequestSchema,
  ScenarioListResponseSchema,
  ScenarioPresetRequestSchema,
  ScenarioResponseSchema,
  ScenarioUpdateRequestSchema,
} from '@meridian/contracts'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import type {
  ScenarioPresetName,
  ScenarioResponse,
  ScenarioUpdateRequest,
} from '../types'
import { ApiError, apiGet, apiPost, apiPut, seg } from './api-client'
import { ENTITY_STALE_TIME, queryKeys } from './query-keys'

const SCENARIO_LIST_LIMIT = 100

// The preset enum contains a space ("Port strike"), so it cannot go through
// seg(). These are fixed contract values, never user input.
const PRESET_SEGMENTS: Record<ScenarioPresetName, string> = {
  Baseline: 'Baseline',
  'Port strike': 'Port%20strike',
}

export function useScenarios(userId: string | null) {
  return useQuery({
    queryKey: userId
      ? queryKeys.scenarios(userId, { limit: SCENARIO_LIST_LIMIT })
      : (['scenarios', 'unauthenticated'] as const),
    queryFn: ({ signal }) =>
      apiGet('/scenarios', ScenarioListResponseSchema, {
        query: { limit: SCENARIO_LIST_LIMIT },
        signal,
      }),
    enabled: userId !== null,
    staleTime: ENTITY_STALE_TIME,
  })
}

export function useScenario(
  userId: string | null,
  scenarioId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: userId
      ? queryKeys.scenario(userId, scenarioId)
      : (['scenarios', 'unauthenticated', scenarioId] as const),
    queryFn: ({ signal }) =>
      apiGet(`/scenarios/${seg(scenarioId)}`, ScenarioResponseSchema, {
        signal,
      }),
    enabled: userId !== null && enabled,
    staleTime: ENTITY_STALE_TIME,
  })
}

function rememberScenario(
  queryClient: QueryClient,
  userId: string | null,
  scenario: ScenarioResponse,
): void {
  if (!userId) return
  queryClient.setQueryData(queryKeys.scenario(userId, scenario.id), scenario)
  void queryClient.invalidateQueries({ queryKey: ['scenarios', userId] })
}

export function useUpdateScenario(userId: string | null, scenarioId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: ScenarioUpdateRequest) =>
      apiPut(
        `/scenarios/${seg(scenarioId)}`,
        ScenarioUpdateRequestSchema,
        body,
        ScenarioResponseSchema,
      ),
    onSuccess: (saved) => rememberScenario(queryClient, userId, saved),
  })
}

export function useCloneScenario(userId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      apiPost(
        `/scenarios/${seg(id)}/clone`,
        ScenarioCloneRequestSchema,
        { name },
        ScenarioResponseSchema,
      ),
    onSuccess: (saved) => rememberScenario(queryClient, userId, saved),
  })
}

export function useLoadScenarioPreset(userId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (preset: ScenarioPresetName) =>
      apiPost(
        `/scenarios/presets/${PRESET_SEGMENTS[preset]}`,
        ScenarioPresetRequestSchema,
        {},
        ScenarioResponseSchema,
      ),
    onSuccess: (saved) => rememberScenario(queryClient, userId, saved),
  })
}

/**
 * UI copy for scenario actions. ApiError already carries a safe message; this
 * only adds the rate-limit retry-after detail the contract exposes.
 */
export function scenarioErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Something went wrong. Please try again.'
  }
  if (error.kind === 'rate_limited' && error.retryAfterSeconds !== undefined) {
    return `Too many requests. Try again in ${error.retryAfterSeconds} seconds.`
  }
  return error.message
}
