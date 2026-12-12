import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { tokenStorage } from '@/lib/api'
import { authService } from '@/services/authService'
import type { LoginRequest, RegisterRequest, User } from '@/types/api'

export interface AuthContextValue {
  user: User | null
  /** True until the initial /auth/me check (if any) has finished. */
  isLoading: boolean
  login: (payload: LoginRequest) => Promise<User>
  register: (payload: RegisterRequest) => Promise<User>
  logout: () => Promise<void>
  /** Re-fetch /auth/me (e.g. after PUT /auth/me). Returns the fresh user or null. */
  refreshUser: () => Promise<User | null>
  /** Replace the cached user directly (e.g. with the PUT /auth/me response). */
  setUser: (user: User | null) => void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(() => tokenStorage.getAccess() !== null)

  const refreshUser = useCallback(async (): Promise<User | null> => {
    if (!tokenStorage.getAccess()) {
      setUser(null)
      return null
    }
    try {
      const me = await authService.me()
      setUser(me)
      return me
    } catch {
      tokenStorage.clear()
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    if (!tokenStorage.getAccess()) return
    let cancelled = false
    authService
      .me()
      .then((me) => {
        if (!cancelled) setUser(me)
      })
      .catch(() => {
        if (!cancelled) {
          tokenStorage.clear()
          setUser(null)
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (payload: LoginRequest): Promise<User> => {
    const pair = await authService.login(payload)
    setUser(pair.user)
    return pair.user
  }, [])

  const register = useCallback(async (payload: RegisterRequest): Promise<User> => {
    const pair = await authService.register(payload)
    setUser(pair.user)
    return pair.user
  }, [])

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authService.logout()
    } catch {
      // Tokens are cleared regardless; a failed revoke must not block logout.
    } finally {
      setUser(null)
      queryClient.clear()
    }
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({ user, isLoading, login, register, logout, refreshUser, setUser }),
    [user, isLoading, login, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
