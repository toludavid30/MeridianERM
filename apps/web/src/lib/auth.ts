import {
  AuthResponseSchema,
  JudgeDemoRequestSchema,
  JudgeDemoResponseSchema,
  LoginRequestSchema,
  MeResponseSchema,
  RegisterRequestSchema,
} from '@meridian/contracts'
import { resetClientState } from '../app/query-client'
import { useAuthStore } from '../stores/auth'
import type {
  AuthResponse,
  JudgeDemoResponse,
  LoginRequest,
  RegisterRequest,
  User,
} from '../types'
import { ApiError, apiGet, apiPost, setOnUnauthorized, setTokenGetter } from './api-client'
import { liveClient } from './live-client'

setTokenGetter(() => useAuthStore.getState().token)
setOnUnauthorized(() => {
  liveClient.stop()
  resetClientState()
})

function normalizeEmail<T extends { email: string }>(input: T): T {
  return { ...input, email: input.email.trim().toLowerCase() }
}

export async function login(input: LoginRequest): Promise<AuthResponse> {
  const session = await apiPost(
    '/auth/login',
    LoginRequestSchema,
    normalizeEmail(input),
    AuthResponseSchema,
  )
  useAuthStore.getState().setSession(session)
  return session
}

export async function register(input: RegisterRequest): Promise<AuthResponse> {
  const session = await apiPost(
    '/auth/register',
    RegisterRequestSchema,
    normalizeEmail(input),
    AuthResponseSchema,
  )
  useAuthStore.getState().setSession(session)
  return session
}

export async function judgeDemo(): Promise<JudgeDemoResponse> {
  const session = await apiPost(
    '/auth/judge-demo',
    JudgeDemoRequestSchema,
    {},
    JudgeDemoResponseSchema,
  )
  useAuthStore.getState().setSession(session)
  return session
}

export async function me(): Promise<User> {
  const user = await apiGet('/auth/me', MeResponseSchema)
  useAuthStore.getState().setUser(user)
  return user
}

export function logout(): void {
  liveClient.stop()
  resetClientState()
}

export function authErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.'

  switch (error.kind) {
    case 'unauthorized':
      return 'Email or password is incorrect.'
    case 'rate_limited':
      return error.retryAfterSeconds === undefined
        ? 'Too many attempts. Please try again later.'
        : `Too many attempts. Try again in ${error.retryAfterSeconds} seconds.`
    case 'network':
      return 'Unable to reach the server. Please try again.'
    case 'timeout':
      return 'The request timed out. Please try again.'
    case 'service_unavailable':
      return 'The service is temporarily unavailable. Please try again.'
    case 'unavailable':
      return "This item isn't available."
    case 'validation':
      return 'Please check the submitted values.'
    case 'bad_response':
      return 'Unexpected response. Please try again.'
    case 'http':
      return error.message
  }
}
