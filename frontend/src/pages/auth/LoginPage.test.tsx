import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/context/AuthContext'
import LoginPage from '@/pages/auth/LoginPage'
import type { User } from '@/types/api'

const mockLogin = vi.fn<AuthContextValue['login']>()
const toastError = vi.fn()

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ login: mockLogin }),
}))
vi.mock('sonner', () => ({
  toast: { error: (msg: string) => toastError(msg), success: vi.fn() },
}))

const USER: User = { id: 1, email: 'a@b.com', full_name: 'A', created_at: '2026-01-01T00:00:00Z' }

function renderLogin(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<h1>Dashboard page</h1>} />
        <Route path="/forms" element={<h1>Forms page</h1>} />
        <Route path="/register" element={<h1>Register page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

function apiError(status: number, detail: string): AxiosError {
  const headers = new AxiosHeaders()
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', { headers }, null, {
    status,
    statusText: '',
    headers: {},
    config: { headers },
    data: { detail },
  })
}

describe('LoginPage', () => {
  beforeEach(() => {
    mockLogin.mockReset()
    toastError.mockReset()
  })

  it('shows validation errors and does not submit an empty form', async () => {
    renderLogin()
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Password is required')).toBeInTheDocument()
    expect(mockLogin).not.toHaveBeenCalled()
  })

  it('logs in and redirects to the dashboard', async () => {
    mockLogin.mockResolvedValue(USER)
    renderLogin()
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com')
    await userEvent.type(screen.getByLabelText('Password'), 'password123')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() =>
      expect(mockLogin).toHaveBeenCalledWith({ email: 'a@b.com', password: 'password123' }),
    )
    expect(await screen.findByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument()
  })

  it('redirects back to location.state.from after login', async () => {
    mockLogin.mockResolvedValue(USER)
    renderLogin({ from: { pathname: '/forms' } })
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com')
    await userEvent.type(screen.getByLabelText('Password'), 'password123')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { name: 'Forms page' })).toBeInTheDocument()
  })

  it('shows the API error in a toast on bad credentials', async () => {
    mockLogin.mockRejectedValue(apiError(401, 'Incorrect email or password'))
    renderLogin()
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-pass')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Incorrect email or password'))
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  })

  it('links to the register page', async () => {
    renderLogin()
    await userEvent.click(screen.getByRole('link', { name: 'Create an account' }))
    expect(await screen.findByRole('heading', { name: 'Register page' })).toBeInTheDocument()
  })
})
