import { ApiErrorSchema, RunExportResponseSchema } from '@meridian/contracts'
import type { ZodType } from 'zod'

const API_BASE = '/api/v1'
const DEFAULT_TIMEOUT_MS = 10_000
const SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/

export type ApiErrorKind =
  | 'unauthorized'
  | 'unavailable'
  | 'rate_limited'
  | 'service_unavailable'
  | 'network'
  | 'timeout'
  | 'bad_response'
  | 'validation'
  | 'http'

export interface ApiRequestOptions {
  signal?: AbortSignal
  query?: URLSearchParams | Record<string, string | number | boolean | null | undefined>
}

type TokenGetter = () => string | null

let tokenGetter: TokenGetter = () => null
let onUnauthorized: (() => void) | null = null

export function setTokenGetter(getter: TokenGetter): void {
  tokenGetter = getter
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorized = handler
}

export class ApiError extends Error {
  readonly status: number | null
  readonly code: string
  readonly kind: ApiErrorKind
  readonly retryAfterSeconds?: number
  readonly requestId?: string

  constructor(input: {
    status: number | null
    code: string
    kind: ApiErrorKind
    message: string
    retryAfterSeconds?: number
    requestId?: string
  }) {
    super(input.message)
    this.name = 'ApiError'
    this.status = input.status
    this.code = input.code
    this.kind = input.kind
    this.retryAfterSeconds = input.retryAfterSeconds
    this.requestId = input.requestId
  }
}

const SAFE_MESSAGES: Record<string, string> = {
  VALIDATION_FAILED: 'Please check the submitted values.',
  UNAUTHENTICATED: 'Please sign in again.',
  FORBIDDEN: "This item isn't available.",
  NOT_FOUND: "This item isn't available.",
  CONFLICT: 'This request conflicts with the current state.',
  PAYLOAD_TOO_LARGE: 'The request is too large.',
  UNSUPPORTED_MEDIA_TYPE: 'The request format is not supported.',
  RATE_LIMITED: 'Too many requests. Please try again later.',
  QUOTA_EXCEEDED: 'The demo limit has been reached.',
  QUEUE_FULL: 'The simulation queue is full. Please try again later.',
  PUBLISH_FAILED: 'The simulation could not be added to the queue. Please try again.',
  INVALID_CONFIG: 'The scenario configuration is invalid. Review it and try again.',
  ENGINE_OFFLINE: 'Live simulation is unavailable; showing precomputed results.',
  BUSY: 'The service is busy. Please try again.',
  SNAPSHOT_NOT_READY: 'The data snapshot is not ready yet.',
  INTERNAL: 'Something went wrong. Please try again.',
}

const STATUS_MESSAGES: Record<number, string> = {
  400: 'The request was rejected.',
  401: 'Please sign in again.',
  403: "This item isn't available.",
  404: "This item isn't available.",
  409: 'The request conflicts with the current state.',
  413: 'The request is too large.',
  415: 'The request format is not supported.',
  429: 'Too many requests. Please try again later.',
  503: 'The service is temporarily unavailable.',
}

function safeMessage(code: string, status: number | null): string {
  return (
    SAFE_MESSAGES[code] ??
    (status === null ? undefined : STATUS_MESSAGES[status]) ??
    'The request failed.'
  )
}

export function seg(value: string): string {
  if (!SEGMENT_PATTERN.test(value)) throw new Error('Invalid path segment')
  return encodeURIComponent(value)
}

function buildUrl(path: string, query?: ApiRequestOptions['query']): string {
  if (
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('?') ||
    path.includes('#') ||
    path.includes('\\') ||
    path.includes('..')
  ) {
    throw new Error('Invalid API path')
  }

  const params = new URLSearchParams()
  if (query instanceof URLSearchParams) {
    query.forEach((value, key) => params.append(key, value))
  } else if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== null && value !== undefined) params.append(key, String(value))
    }
  }

  const search = params.toString()
  return `${API_BASE}${path}${search ? `?${search}` : ''}`
}

function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    throw new ApiError({
      status: null,
      code: 'VALIDATION_FAILED',
      kind: 'validation',
      message: 'The request was rejected.',
    })
  }
  return parsed.data
}

function isNetworkError(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof DOMException && error.name === 'NetworkError')
  )
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const callerSignal = init.signal
  let timedOut = false

  const timeout = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, DEFAULT_TIMEOUT_MS)

  const abortFromCaller = () => controller.abort(callerSignal?.reason)
  if (callerSignal?.aborted) abortFromCaller()
  else callerSignal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (error) {
    if (timedOut) {
      throw new ApiError({
        status: null,
        code: 'TIMEOUT',
        kind: 'timeout',
        message: 'The request timed out.',
      })
    }
    throw error
  } finally {
    clearTimeout(timeout)
    callerSignal?.removeEventListener('abort', abortFromCaller)
  }
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined

  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds)

  const date = Date.parse(value)
  if (Number.isFinite(date)) return Math.max(0, Math.ceil((date - Date.now()) / 1000))
  return undefined
}

async function errorFromResponse(response: Response): Promise<ApiError> {
  const status = response.status
  const retryAfterSeconds = parseRetryAfter(response.headers.get('Retry-After'))

  let code: string | undefined
  let requestId: string | undefined
  try {
    const payload: unknown = await response.json()
    const parsed = ApiErrorSchema.safeParse(payload)
    if (parsed.success) {
      code = parsed.data.error.code
      requestId = parsed.data.error.requestId
    }
  } catch {
    // Non-JSON error bodies are replaced with a safe fallback below.
  }
  requestId ??= response.headers.get('X-Request-ID') ?? undefined

  if (status === 401) {
    onUnauthorized?.()
    const safeCode = code ?? 'UNAUTHENTICATED'
    return new ApiError({
      status,
      code: safeCode,
      kind: 'unauthorized',
      message: safeMessage(safeCode, status),
      requestId,
    })
  }

  if (status === 403 || status === 404) {
    return new ApiError({
      status: 404,
      code: 'NOT_FOUND',
      kind: 'unavailable',
      message: "This item isn't available.",
      requestId,
    })
  }

  if (status === 429) {
    const safeCode = code ?? 'RATE_LIMITED'
    return new ApiError({
      status,
      code: safeCode,
      kind: 'rate_limited',
      message: safeMessage(safeCode, status),
      retryAfterSeconds,
      requestId,
    })
  }

  if (status === 503) {
    const safeCode = code ?? 'SERVICE_UNAVAILABLE'
    return new ApiError({
      status,
      code: safeCode,
      kind: 'service_unavailable',
      message: safeMessage(safeCode, status),
      requestId,
    })
  }

  const safeCode = code ?? `HTTP_${status}`
  return new ApiError({
    status,
    code: safeCode,
    kind: 'http',
    message: safeMessage(safeCode, status),
    requestId,
  })
}

interface RequestSpecBase {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: string
  body?: unknown
  options?: ApiRequestOptions
  retryNetwork: boolean
  accept?: string
}

interface RequestSpec<TResponse> extends RequestSpecBase {
  resSchema: ZodType<TResponse>
}

async function sendRequest(spec: RequestSpecBase): Promise<Response> {
  const url = buildUrl(spec.path, spec.options?.query)
  const headers = new Headers({
    Accept: spec.accept ?? 'application/json',
    'Content-Type': 'application/json',
    'X-Request-ID': crypto.randomUUID(),
  })

  const token = tokenGetter()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const init: RequestInit = {
    method: spec.method,
    headers,
    signal: spec.options?.signal,
  }
  if (spec.body !== undefined) init.body = JSON.stringify(spec.body)

  // shortcut: one immediate GET retry, add backoff if retries reach the gateway in bursts.
  let attempt = 0
  while (true) {
    try {
      const response = await fetchWithTimeout(url, init)
      if (!response.ok) throw await errorFromResponse(response)
      return response
    } catch (error) {
      if (error instanceof ApiError) throw error

      if (!spec.retryNetwork || attempt >= 1 || !isNetworkError(error)) {
        if (isNetworkError(error)) {
          throw new ApiError({
            status: null,
            code: 'NETWORK_ERROR',
            kind: 'network',
            message: 'Network request failed.',
          })
        }
        throw error
      }

      attempt += 1
    }
  }
}

async function request<TResponse>(spec: RequestSpec<TResponse>): Promise<TResponse> {
  const response = await sendRequest(spec)
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new ApiError({
      status: response.status,
      code: 'BAD_RESPONSE',
      kind: 'bad_response',
      message: 'Unexpected response.',
      requestId: response.headers.get('X-Request-ID') ?? undefined,
    })
  }

  const parsed = spec.resSchema.safeParse(payload)
  if (!parsed.success) {
    throw new ApiError({
      status: response.status,
      code: 'BAD_RESPONSE',
      kind: 'bad_response',
      message: 'Unexpected response.',
      requestId: response.headers.get('X-Request-ID') ?? undefined,
    })
  }
  return parsed.data
}

export async function apiGetDownload(
  path: string,
  format: 'json' | 'csv',
  filename: string,
  options?: Pick<ApiRequestOptions, 'signal'>,
): Promise<void> {
  const response = await sendRequest({
    method: 'GET',
    path,
    options: { ...options, query: { format } },
    retryNetwork: true,
    accept: format === 'csv' ? 'text/csv' : 'application/json',
  })

  let payload: unknown
  try {
    payload =
      format === 'csv'
        ? await response.clone().text()
        : await response.clone().json()
  } catch {
    throw new ApiError({
      status: response.status,
      code: 'BAD_RESPONSE',
      kind: 'bad_response',
      message: 'Unexpected export response.',
      requestId: response.headers.get('X-Request-ID') ?? undefined,
    })
  }

  const parsed = RunExportResponseSchema.safeParse(payload)
  if (
    !parsed.success ||
    (format === 'csv' && typeof parsed.data !== 'string')
  ) {
    throw new ApiError({
      status: response.status,
      code: 'BAD_RESPONSE',
      kind: 'bad_response',
      message: 'Unexpected export response.',
      requestId: response.headers.get('X-Request-ID') ?? undefined,
    })
  }

  const safeFilename =
    filename.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 128) || 'export'
  const objectUrl = URL.createObjectURL(await response.blob())
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = safeFilename

  try {
    anchor.click()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }
}

export function apiGet<T>(
  path: string,
  resSchema: ZodType<T>,
  options?: ApiRequestOptions,
): Promise<T> {
  return request({ method: 'GET', path, resSchema, options, retryNetwork: true })
}

export async function apiPost<TBody, TResponse>(
  path: string,
  reqSchema: ZodType<TBody>,
  body: unknown,
  resSchema: ZodType<TResponse>,
  options?: ApiRequestOptions,
): Promise<TResponse> {
  return request({
    method: 'POST',
    path,
    resSchema,
    body: parseBody(reqSchema, body),
    options,
    retryNetwork: false,
  })
}

export async function apiPut<TBody, TResponse>(
  path: string,
  reqSchema: ZodType<TBody>,
  body: unknown,
  resSchema: ZodType<TResponse>,
  options?: ApiRequestOptions,
): Promise<TResponse> {
  return request({
    method: 'PUT',
    path,
    resSchema,
    body: parseBody(reqSchema, body),
    options,
    retryNetwork: false,
  })
}

export function apiDelete<T>(
  path: string,
  resSchema: ZodType<T>,
  options?: ApiRequestOptions,
): Promise<T> {
  return request({ method: 'DELETE', path, resSchema, options, retryNetwork: false })
}
