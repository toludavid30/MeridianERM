import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { queryClient } from '../app/query-client'
import { SESSION_STORAGE_KEY, useAuthStore } from '../stores/auth'
import type { AuthResponse, JudgeDemoResponse } from '../types'
import { server } from '../test-setup'
import { judgeDemo, login, logout, me, register } from './auth'

const session: AuthResponse = {
  token: 'jwt-token',
  user: { id: 'u1', email: 'analyst@meridian.test', role: 'analyst' },
}

beforeEach(() => {
  useAuthStore.getState().reset()
  queryClient.clear()
  window.history.replaceState(null, '', '/')
})

describe('auth', () => {
  it('logs in, normalizes the email, and mirrors the session', async () => {
    let requestBody: unknown
    server.use(
      http.post('/api/v1/auth/login', async ({ request }) => {
        requestBody = await request.json()
        return HttpResponse.json(session)
      }),
    )

    await expect(
      login({
        email: '  Analyst@Meridian.Test  ',
        password: 'correct-horse-battery',
      }),
    ).resolves.toEqual(session)

    expect(requestBody).toEqual({
      email: 'analyst@meridian.test',
      password: 'correct-horse-battery',
    })
    expect(useAuthStore.getState()).toMatchObject({
      token: session.token,
      user: session.user,
    })
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe(JSON.stringify(session))
  })

  it('rejects a failed login and clears the session', async () => {
    server.use(
      http.post('/api/v1/auth/login', () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'invalid credentials' } },
          { status: 401 },
        ),
      ),
    )

    await expect(
      login({ email: 'analyst@meridian.test', password: 'wrong-password' }),
    ).rejects.toMatchObject({ status: 401, kind: 'unauthorized' })

    expect(useAuthStore.getState().token).toBeNull()
    expect(useAuthStore.getState().user).toBeNull()
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  it('survives a refresh through the sessionStorage mirror', async () => {
    server.use(
      http.post('/api/v1/auth/login', () => HttpResponse.json(session)),
    )

    await login({ email: session.user.email, password: 'correct-horse-battery' })
    useAuthStore.setState({ token: null, user: null })
    useAuthStore.getState().hydrate()

    expect(useAuthStore.getState()).toMatchObject({
      token: session.token,
      user: session.user,
    })
  })

  it('ignores tampered sessionStorage values', () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, '{not-json')
    useAuthStore.getState().hydrate()

    expect(useAuthStore.getState().token).toBeNull()
    expect(useAuthStore.getState().user).toBeNull()
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()

    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: 'only-token' }))
    useAuthStore.getState().hydrate()

    expect(useAuthStore.getState().token).toBeNull()
    expect(useAuthStore.getState().user).toBeNull()
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  it('starts a judge demo session and keeps the baseline run out of storage', async () => {
    const demoSession: JudgeDemoResponse = {
      token: 'demo-token',
      user: { id: 'demo-1', email: 'demo@meridian.test', role: 'demo' },
      templateBaselineRunId: 'r_01ARZ3NDEKTSV4RRFFQ69G5FAV',
    }
    server.use(
      http.post('/api/v1/auth/judge-demo', () => HttpResponse.json(demoSession)),
    )

    await expect(judgeDemo()).resolves.toEqual(demoSession)
    expect(useAuthStore.getState().token).toBe(demoSession.token)
    expect(useAuthStore.getState().user).toEqual(demoSession.user)
    expect(JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY) ?? '{}')).toEqual({
      token: demoSession.token,
      user: demoSession.user,
    })

    // The extra onboarding field must not break the strict session restore.
    useAuthStore.setState({ token: null, user: null })
    useAuthStore.getState().hydrate()
    expect(useAuthStore.getState()).toMatchObject({
      token: demoSession.token,
      user: demoSession.user,
    })
  })

  it('registers, normalizes the email, and mirrors the session', async () => {
    let requestBody: unknown
    server.use(
      http.post('/api/v1/auth/register', async ({ request }) => {
        requestBody = await request.json()
        return HttpResponse.json(session)
      }),
    )

    await expect(
      register({
        email: '  New.User@Meridian.Test  ',
        password: 'correct-horse-battery',
      }),
    ).resolves.toEqual(session)

    expect(requestBody).toEqual({
      email: 'new.user@meridian.test',
      password: 'correct-horse-battery',
    })
    expect(useAuthStore.getState().token).toBe(session.token)
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe(JSON.stringify(session))
  })

  it('refreshes the current user from /auth/me', async () => {
    server.use(
      http.post('/api/v1/auth/login', () => HttpResponse.json(session)),
    )
    await login({ email: session.user.email, password: 'correct-horse-battery' })

    const updated = { ...session.user, role: 'viewer' as const }
    server.use(http.get('/api/v1/auth/me', () => HttpResponse.json(updated)))

    await expect(me()).resolves.toEqual(updated)
    expect(useAuthStore.getState().user).toEqual(updated)
    expect(JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY) ?? '{}')).toMatchObject({
      user: updated,
    })
  })

  it('clears state when an authenticated request is rejected', async () => {
    server.use(
      http.post('/api/v1/auth/login', () => HttpResponse.json(session)),
    )
    await login({ email: session.user.email, password: 'correct-horse-battery' })
    queryClient.setQueryData(['runs', session.user.id], [{ id: 'r1' }])

    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'expired' } },
          { status: 401 },
        ),
      ),
    )

    await expect(me()).rejects.toMatchObject({ status: 401, kind: 'unauthorized' })
    expect(useAuthStore.getState().token).toBeNull()
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    expect(queryClient.getQueryData(['runs', session.user.id])).toBeUndefined()
  })

  it('clears the token, mirror, query cache, and route on logout', async () => {
    server.use(
      http.post('/api/v1/auth/login', () => HttpResponse.json(session)),
    )
    await login({ email: session.user.email, password: 'correct-horse-battery' })
    queryClient.setQueryData(['runs', session.user.id], [{ id: 'r1' }])

    logout()

    expect(useAuthStore.getState().token).toBeNull()
    expect(useAuthStore.getState().user).toBeNull()
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    expect(queryClient.getQueryData(['runs', session.user.id])).toBeUndefined()
    expect(window.location.pathname).toBe('/')
  })
})
