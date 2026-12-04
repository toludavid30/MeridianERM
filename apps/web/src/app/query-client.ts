import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../lib/api-client'
import { ENTITY_STALE_TIME, RESULTS_STALE_TIME } from '../lib/query-keys'
import { useAuthStore } from '../stores/auth'
import { useLiveRunsStore } from '../stores/live-runs'

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false

  if (error instanceof ApiError) {
    if (error.status !== null && error.status >= 400 && error.status < 500) {
      return false
    }
    return error.kind === 'network' || error.kind === 'timeout'
  }

  return error instanceof TypeError
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: ENTITY_STALE_TIME,
      retry: shouldRetryQuery,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
})

// Prefix defaults only. Actual result keys are scoped by userId via queryKeys.results.
queryClient.setQueryDefaults(['results'], {
  staleTime: RESULTS_STALE_TIME,
  refetchOnWindowFocus: false,
})

export function resetClientState(): void {
  queryClient.clear()
  useAuthStore.getState().reset()
  useLiveRunsStore.getState().reset()
  // Mounted routes redirect through RequireAuth once the token is cleared; this
  // replaceState keeps the URL safe for callers that run before the router mounts.
  if (typeof window !== 'undefined') window.history.replaceState(null, '', '/')
}
