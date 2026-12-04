import type { EntityKind, PaginationQuery, RunListQuery } from '../types'

// Template runs are shared and read-only, but the current API response does not
// expose is_template, so every run stays under the current user's scope for now.

export const ENTITY_STALE_TIME = 30_000
export const RESULTS_STALE_TIME = Infinity

export const queryKeys = {
  // Service readiness is global, not owned by a user.
  ready: () => ['ready'] as const,

  runs: (userId: string, query?: Partial<RunListQuery>) =>
    query === undefined
      ? (['runs', userId] as const)
      : (['runs', userId, query] as const),

  run: (userId: string, runId: string) => ['runs', userId, runId] as const,

  results: (userId: string, runId: string) => ['results', userId, runId] as const,

  samples: (userId: string, runId: string, metric: string, chunk: number) =>
    ['samples', userId, runId, metric, chunk] as const,

  scenarios: (userId: string, query?: Partial<PaginationQuery>) =>
    query === undefined
      ? (['scenarios', userId] as const)
      : (['scenarios', userId, query] as const),

  scenario: (userId: string, scenarioId: string) =>
    ['scenarios', userId, scenarioId] as const,

  compare: (userId: string, ids: readonly string[]) =>
    ['compare', userId, ...ids] as const,

  methods: (userId: string, resource: string) =>
    ['methods', userId, resource] as const,

  entities: (userId: string, kind: EntityKind, query?: Partial<PaginationQuery>) =>
    query === undefined
      ? (['entities', userId, kind] as const)
      : (['entities', userId, kind, query] as const),

  entity: (userId: string, kind: EntityKind, id: string) =>
    ['entities', userId, kind, id] as const,
} as const

export function isResultsQueryKey(key: readonly unknown[]): boolean {
  return key[0] === 'results'
}

export function staleTimeForQueryKey(key: readonly unknown[]): number {
  return isResultsQueryKey(key) ? RESULTS_STALE_TIME : ENTITY_STALE_TIME
}
