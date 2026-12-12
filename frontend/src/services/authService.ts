import api, { tokenStorage } from '@/lib/api'
import type {
  LoginRequest,
  RegisterRequest,
  TokenPair,
  UpdateMeRequest,
  User,
} from '@/types/api'

export const authService = {
  /** POST /auth/register — stores the returned tokens. */
  async register(payload: RegisterRequest): Promise<TokenPair> {
    const { data } = await api.post<TokenPair>('/auth/register', payload)
    tokenStorage.set(data)
    return data
  },

  /** POST /auth/login (JSON body) — stores the returned tokens. */
  async login(payload: LoginRequest): Promise<TokenPair> {
    const { data } = await api.post<TokenPair>('/auth/login', payload)
    tokenStorage.set(data)
    return data
  },

  /** POST /auth/logout — revokes the refresh token server-side; always clears local tokens. */
  async logout(): Promise<void> {
    const refreshToken = tokenStorage.getRefresh()
    try {
      if (refreshToken) {
        await api.post('/auth/logout', { refresh_token: refreshToken })
      }
    } finally {
      tokenStorage.clear()
    }
  },

  /** GET /auth/me */
  async me(): Promise<User> {
    const { data } = await api.get<User>('/auth/me')
    return data
  },

  /** PUT /auth/me — update name and/or password. */
  async updateMe(payload: UpdateMeRequest): Promise<User> {
    const { data } = await api.put<User>('/auth/me', payload)
    return data
  },
}

export default authService
