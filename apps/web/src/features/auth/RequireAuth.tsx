import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth'

interface RequireAuthProps {
  children?: ReactNode
}

export function RequireAuth({ children }: RequireAuthProps) {
  const token = useAuthStore((state) => state.token)

  if (!token) {
    return <Navigate to="/" replace state={{ authRequired: true }} />
  }
  return children ?? <Outlet />
}
