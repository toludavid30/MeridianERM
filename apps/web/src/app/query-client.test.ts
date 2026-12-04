import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { ApiError } from '../lib/api-client'
import { login } from '../lib/auth'
import {
  ENTITY_STALE_TIME,
  RESULTS_STALE_TIME,
  queryKeys,
  staleTimeForQueryKey,
} from '../lib/query-keys'
import { SESSION_STORAGE_KEY, useAuthStore } from '../stores/auth'
import { useLiveRunsStore } from '../stores/live-runs'
import { server } from '../test-setup'
import type { AuthResponse } from '../types'
import { queryClient, resetClientState, shouldRetryQuery } from './query-client'

const userA: AuthResponse = {
  token: 'token-a',
  user: { id: 'user-a', email: 'a@meridian.test', role: 'analyst' },
}

const userB: AuthResponse = {
  token: 'token-b',
  user: { id: 'user-b', email: 'b@meridian.test', role: 'analyst' },
}

beforeEach(() => {
  queryClient.clear()
  useAuthStore.getState().reset()
  useLiveRunsStore.getState().reset()
  window.history.replaceState(null, '', '/')
})

describe('queryClient', () => {
  it('does not expose user A cached run data after user B logs in', async () => {
    server.use(
      http.post('/api/v1/auth/login', async ({ request }) => {
        const body = (await request.json()) as { email: string }
        return HttpResponse.json(body.email === userA.user.email ? userA : userB)
      }),
    )

    await login({ email: userA.user.email, password: 'correct-horse-battery' })
    queryClient.setQueryData(queryKeys.runs(userA.user.id), [{ id: 'run-a' }])
    queryClient.setQueryData(queryKeys.run(userA.user.id, 'run-a'), {
      id: 'run-a',
      status: 'completed',
    })
    useLiveRunsStore.setState({
      runs: {
        'run-a': {
          progress: {
            type: 'run.progress',
            runId: 'run-a',
            seq: 1,
            ts: '2026-11-29T00:00:00.000Z',
            pct: 50,
            iterationsDone: 500,
            itersPerSec: 100,
            partial: { meanLoss: 1, var95: 2 },
          },
          trace: [{ iterationsDone: 500, meanLoss: 1, var95: 2 }],
        },
      },
    })

    resetClientState()

    expect(queryClient.getQueryData(queryKeys.runs(userA.user.id))).toBeUndefined()
    expect(
      queryClient.getQueryData(queryKeys.run(userA.user.id, 'run-a')),
    ).toBeUndefined()
    expect(useAuthStore.getState().token).toBeNull()
    expect(useLiveRunsStore.getState().runs).toEqual({})
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()

    await login({ email: userB.user.email, password: 'correct-horse-battery' })

    expect(useAuthStore.getState().user).toEqual(userB.user)
    expect(queryClient.getQueryData(queryKeys.runs(userA.user.id))).toBeUndefined()
    expect(queryClient.getQueryData(queryKeys.runs(userB.user.id))).toBeUndefined()
  })

  it('retries network failures at most once and never retries 4xx', () => {
    const networkError = new ApiError({
      status: null,
      code: 'NETWORK_ERROR',
      kind: 'network',
      message: 'Network request failed.',
    })
    const notFound = new ApiError({
      status: 404,
      code: 'NOT_FOUND',
      kind: 'unavailable',
      message: "This item isn't available.",
    })

    expect(shouldRetryQuery(0, networkError)).toBe(true)
    expect(shouldRetryQuery(1, networkError)).toBe(false)
    expect(shouldRetryQuery(0, notFound)).toBe(false)
    expect(queryClient.getDefaultOptions().mutations?.retry).toBe(false)
  })

  it('uses immutable results and short-lived entity defaults', () => {
    expect(staleTimeForQueryKey(queryKeys.results('user-a', 'run-1'))).toBe(
      RESULTS_STALE_TIME,
    )
    expect(staleTimeForQueryKey(queryKeys.entities('user-a', 'suppliers'))).toBe(
      ENTITY_STALE_TIME,
    )
    expect(ENTITY_STALE_TIME).toBeLessThan(RESULTS_STALE_TIME)

    const defaults = queryClient.getDefaultOptions()
    expect(defaults.queries?.staleTime).toBe(ENTITY_STALE_TIME)
    expect(defaults.queries?.refetchOnWindowFocus).toBe(false)
    expect(
      queryClient.getQueryDefaults(queryKeys.results('user-a', 'run-1')),
    ).toMatchObject({
      staleTime: RESULTS_STALE_TIME,
      refetchOnWindowFocus: false,
    })
  })
})
