import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingState } from '@/components/common/LoadingState'
import { useAuth } from '@/hooks/useAuth'

interface FromState {
  from?: { pathname?: string; search?: string }
}

/** For /login and /register: signed-in users are sent on (to `state.from` or /dashboard). */
export function GuestRoute() {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) return <LoadingState fullScreen />
  if (user) {
    const from = (location.state as FromState | null)?.from
    const target = from?.pathname ? `${from.pathname}${from.search ?? ''}` : '/dashboard'
    return <Navigate to={target} replace />
  }
  return <Outlet />
}

export default GuestRoute
