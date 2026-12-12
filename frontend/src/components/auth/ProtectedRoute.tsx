import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingState } from '@/components/common/LoadingState'
import { useAuth } from '@/hooks/useAuth'

/**
 * Guards authenticated routes. Use as a layout route (`<Route element={<ProtectedRoute />}>`)
 * or wrap children directly. Unauthenticated users go to /login with `state.from` set,
 * so the login page can send them back afterwards.
 */
export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) return <LoadingState fullScreen label="Loading your workspace…" />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return children ? <>{children}</> : <Outlet />
}

export default ProtectedRoute
