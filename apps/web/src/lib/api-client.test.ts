import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { server } from '../test-setup'
import {
  ApiError,
  apiGet,
  apiPost,
  seg,
  setOnUnauthorized,
  setTokenGetter,
} from './api-client'

const OkSchema = z.object({ ok: z.boolean() }).strict()

function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  throw error
}

async function getApiError(path: string): Promise<ApiError> {
  try {
    await apiGet(path, OkSchema)
  } catch (error) {
    return asApiError(error)
  }
  throw new Error('Expected the request to fail')
}

afterEach(() => {
  setTokenGetter(() => null)
  setOnUnauthorized(null)
})

describe('api-client', () => {
  it('calls the registered onUnauthorized callback on 401', async () => {
    const onUnauthorized = vi.fn()
    setOnUnauthorized(onUnauthorized)
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'expired' } },
          { status: 401 },
        ),
      ),
    )

    const error = await getApiError('/auth/me')

    expect(onUnauthorized).toHaveBeenCalledOnce()
    expect(error).toMatchObject({ status: 401, kind: 'unauthorized' })
  })

  it('maps 403 and 404 to indistinguishable unavailable errors', async () => {
    server.use(
      http.get('/api/v1/things/forbidden', () =>
        HttpResponse.json(
          { error: { code: 'FORBIDDEN', message: 'no' } },
          { status: 403 },
        ),
      ),
      http.get('/api/v1/things/missing', () =>
        HttpResponse.json(
          { error: { code: 'NOT_FOUND', message: 'no' } },
          { status: 404 },
        ),
      ),
    )

    const forbidden = await getApiError('/things/forbidden')
    const missing = await getApiError('/things/missing')

    expect({
      status: forbidden.status,
      code: forbidden.code,
      kind: forbidden.kind,
      message: forbidden.message,
    }).toEqual({
      status: missing.status,
      code: missing.code,
      kind: missing.kind,
      message: missing.message,
    })
  })

  it('exposes retryAfterSeconds on 429', async () => {
    server.use(
      http.get('/api/v1/limited', () =>
        HttpResponse.json(
          { error: { code: 'RATE_LIMITED', message: 'raw server text' } },
          { status: 429, headers: { 'Retry-After': '7' } },
        ),
      ),
    )

    const error = await getApiError('/limited')

    expect(error).toMatchObject({
      status: 429,
      kind: 'rate_limited',
      retryAfterSeconds: 7,
    })
    expect(error.message).not.toContain('raw server text')
  })

  it('rejects a response that does not match the contract schema', async () => {
    server.use(http.get('/api/v1/bad', () => HttpResponse.json({ ok: 'yes' })))

    const error = await getApiError('/bad')

    expect(error).toMatchObject({ code: 'BAD_RESPONSE', kind: 'bad_response' })
  })

  it('rejects an extra request body field before sending', async () => {
    const handler = vi.fn(() => HttpResponse.json({ ok: true }))
    server.use(http.post('/api/v1/things', handler))
    const reqSchema = z.object({ name: z.string() }).strict()

    const error = await apiPost(
      '/things',
      reqSchema,
      { name: 'x', extra: true },
      OkSchema,
    ).catch(asApiError)

    expect(error).toMatchObject({ code: 'VALIDATION_FAILED', kind: 'validation' })
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects path segments that are not single safe tokens', () => {
    expect(() => seg('../x')).toThrow()
    expect(() => seg('a/b')).toThrow()
    expect(seg('r_01ABC')).toBe('r_01ABC')
  })

  it('never retries POST on network failure', async () => {
    let calls = 0
    server.use(
      http.post('/api/v1/things', () => {
        calls += 1
        return HttpResponse.error()
      }),
    )
    const reqSchema = z.object({ name: z.string() }).strict()

    const error = await apiPost('/things', reqSchema, { name: 'x' }, OkSchema).catch(
      asApiError,
    )

    expect(error).toMatchObject({ code: 'NETWORK_ERROR', kind: 'network' })
    expect(calls).toBe(1)
  })

  it('retries GET once on network failure', async () => {
    let calls = 0
    server.use(
      http.get('/api/v1/flaky', () => {
        calls += 1
        return calls === 1 ? HttpResponse.error() : HttpResponse.json({ ok: true })
      }),
    )

    await expect(apiGet('/flaky', OkSchema)).resolves.toEqual({ ok: true })
    expect(calls).toBe(2)
  })

  it('attaches the bearer token and a request id', async () => {
    setTokenGetter(() => 'secret-token')
    let authorization: string | null = null
    let requestId: string | null = null
    server.use(
      http.get('/api/v1/ping', ({ request }) => {
        authorization = request.headers.get('Authorization')
        requestId = request.headers.get('X-Request-ID')
        return HttpResponse.json({ ok: true })
      }),
    )

    await apiGet('/ping', OkSchema)

    expect(authorization).toBe('Bearer secret-token')
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    )
  })

  it('builds query strings with URLSearchParams', async () => {
    let search = ''
    server.use(
      http.get('/api/v1/search', ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json({ ok: true })
      }),
    )

    await apiGet('/search', OkSchema, {
      query: new URLSearchParams({ q: 'a b', limit: '5' }),
    })

    expect(search).toBe('?q=a+b&limit=5')
  })

  it('types 503 responses as service unavailable', async () => {
    server.use(
      http.get('/api/v1/down', () =>
        HttpResponse.json(
          { error: { code: 'ENGINE_OFFLINE', message: 'down' } },
          { status: 503 },
        ),
      ),
    )

    const error = await getApiError('/down')

    expect(error).toMatchObject({ status: 503, kind: 'service_unavailable' })
  })
})
