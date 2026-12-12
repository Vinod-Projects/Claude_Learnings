import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import type { TokenPair, ValidationErrorItem } from '@/types/api'

const RAW_API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:8000'

/** Backend origin without trailing slash, e.g. "http://localhost:8000". */
export const API_ORIGIN = RAW_API_URL.replace(/\/+$/, '')
/** Base URL for every API call, e.g. "http://localhost:8000/api/v1". */
export const API_BASE_URL = `${API_ORIGIN}/api/v1`

export const ACCESS_TOKEN_KEY = 'fh_access'
export const REFRESH_TOKEN_KEY = 'fh_refresh'

/* ------------------------------------------------------------------ */
/* Token storage                                                      */
/* ------------------------------------------------------------------ */

export const tokenStorage = {
  getAccess: (): string | null => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefresh: (): string | null => localStorage.getItem(REFRESH_TOKEN_KEY),
  set(pair: Pick<TokenPair, 'access_token' | 'refresh_token'>): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, pair.access_token)
    localStorage.setItem(REFRESH_TOKEN_KEY, pair.refresh_token)
  },
  clear(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
  },
}

/* ------------------------------------------------------------------ */
/* Axios instance                                                     */
/* ------------------------------------------------------------------ */

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = tokenStorage.getAccess()
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`)
  }
  return config
})

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean }

/** Endpoints whose 401 means "bad credentials", never "expired access token". */
const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout']

/** One in-flight refresh shared by every request that hit a 401 at the same time. */
let refreshPromise: Promise<string> | null = null

async function refreshAccessToken(): Promise<string> {
  const refreshToken = tokenStorage.getRefresh()
  if (!refreshToken) throw new Error('No refresh token')
  // Plain axios (not `api`) so this call never goes through the interceptors.
  const { data } = await axios.post<TokenPair>(`${API_BASE_URL}/auth/refresh`, {
    refresh_token: refreshToken,
  })
  tokenStorage.set(data)
  return data.access_token
}

/** Called when the session cannot be recovered. Overridable (e.g. in tests). */
export let onSessionExpired = (): void => {
  tokenStorage.clear()
  const path = window.location.pathname
  if (path !== '/login' && !path.startsWith('/f/')) {
    window.location.assign('/login')
  }
}

export function setOnSessionExpired(handler: () => void): void {
  onSessionExpired = handler
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined
    const status = error.response?.status
    const url = original?.url ?? ''

    if (
      status !== 401 ||
      !original ||
      original._retry ||
      NO_REFRESH_PATHS.some((p) => url.includes(p))
    ) {
      return Promise.reject(error)
    }

    original._retry = true
    try {
      refreshPromise ??= refreshAccessToken().finally(() => {
        refreshPromise = null
      })
      const newToken = await refreshPromise
      original.headers.set('Authorization', `Bearer ${newToken}`)
      return api(original as AxiosRequestConfig)
    } catch (refreshError) {
      onSessionExpired()
      return Promise.reject(refreshError instanceof AxiosError ? error : refreshError)
    }
  },
)

/* ------------------------------------------------------------------ */
/* Error helpers                                                      */
/* ------------------------------------------------------------------ */

function isValidationErrorList(value: unknown): value is ValidationErrorItem[] {
  return (
    Array.isArray(value) &&
    value.every((v) => typeof v === 'object' && v !== null && 'msg' in v)
  )
}

function formatValidationItem(item: ValidationErrorItem): string {
  // loc is e.g. ["body", "answers", 0, "value_number"]; drop the "body"/"query" prefix.
  const field = item.loc.filter((p) => p !== 'body' && p !== 'query' && p !== 'path').join('.')
  const msg = item.msg.replace(/^Value error, /, '')
  return field ? `${field}: ${msg}` : msg
}

/**
 * Human-readable message for any thrown value. Reads FastAPI's `detail`
 * (a string, or the 422 validation array) and falls back to sensible defaults.
 */
export function getErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const data: unknown = err.response?.data
    if (data && typeof data === 'object' && 'detail' in data) {
      const detail = (data as { detail: unknown }).detail
      if (typeof detail === 'string' && detail.trim()) return detail
      if (isValidationErrorList(detail) && detail.length > 0) {
        return detail.map(formatValidationItem).join('; ')
      }
    }
    if (!err.response) return 'Cannot reach the server. Check your connection and try again.'
    if (err.response.status === 429) return 'Too many requests. Please wait a moment and try again.'
    if (err.response.status >= 500) return 'Server error. Please try again later.'
    return err.message || fallback
  }
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'string' && err) return err
  return fallback
}

/** HTTP status of an axios error, or undefined. */
export function getErrorStatus(err: unknown): number | undefined {
  return axios.isAxiosError(err) ? err.response?.status : undefined
}

export default api
