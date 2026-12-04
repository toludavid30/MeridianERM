import { AuthResponseSchema } from '@meridian/contracts'
import { create } from 'zustand'
import type { AuthResponse, User } from '../types'

export const SESSION_STORAGE_KEY = 'meridian.session'

function readStoredSession(): AuthResponse | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null

    const parsed = AuthResponseSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY)
      return null
    }
    return parsed.data
  } catch {
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY)
    } catch {
      // Storage can be unavailable or throw; memory remains authoritative.
    }
    return null
  }
}

function persistSession(session: AuthResponse): void {
  try {
    // Store only the canonical session fields: a judge-demo response carries
    // extra onboarding data that AuthResponseSchema (strict) must not see on reload.
    sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ token: session.token, user: session.user }),
    )
  } catch {
    // Storage can be unavailable or throw; memory remains authoritative.
  }
}

function clearStoredSession(): void {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Storage can be unavailable or throw; memory remains authoritative.
  }
}

interface AuthState {
  token: string | null
  user: User | null
  setSession: (session: AuthResponse) => void
  setUser: (user: User) => void
  hydrate: () => void
  reset: () => void
}

const initialSession = readStoredSession()

export const useAuthStore = create<AuthState>()((set, get) => ({
  token: initialSession?.token ?? null,
  user: initialSession?.user ?? null,
  setSession: (session) => {
    persistSession(session)
    set({ token: session.token, user: session.user })
  },
  setUser: (user) => {
    const token = get().token
    if (!token) return
    persistSession({ token, user })
    set({ user })
  },
  hydrate: () => {
    const session = readStoredSession()
    set({ token: session?.token ?? null, user: session?.user ?? null })
  },
  reset: () => {
    clearStoredSession()
    set({ token: null, user: null })
  },
}))
