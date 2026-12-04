import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth'
import { LoginForm } from './LoginForm'
import { RegisterForm } from './RegisterForm'

type Mode = 'login' | 'register'

/**
 * Public entry for email/password users. The judge demo stays on the landing
 * page so the one-click path never passes through this screen.
 */
export function AuthPage() {
  const [mode, setMode] = useState<Mode>('login')
  const navigate = useNavigate()
  const token = useAuthStore((state) => state.token)

  if (token) return <Navigate to="/overview" replace />

  return (
    <div className="py-8">
      {mode === 'login' ? (
        <LoginForm onSuccess={() => navigate('/overview')} />
      ) : (
        <RegisterForm onSuccess={() => navigate('/overview')} />
      )}

      <p className="mt-4 text-center text-sm text-[var(--color-dark-slate-light)]">
        {mode === 'login' ? 'Need an account?' : 'Already have an account?'}{' '}
        <button
          type="button"
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          className="font-semibold text-[var(--color-orange)] underline"
        >
          {mode === 'login' ? 'Create one' : 'Sign in'}
        </button>
      </p>
    </div>
  )
}
