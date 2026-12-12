import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/context/AuthContext'
import RegisterPage from '@/pages/auth/RegisterPage'
import type { User } from '@/types/api'

const mockRegister = vi.fn<AuthContextValue['register']>()
const toastError = vi.fn()

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ register: mockRegister }),
}))
vi.mock('sonner', () => ({
  toast: { error: (msg: string) => toastError(msg), success: vi.fn() },
}))

const USER: User = { id: 1, email: 'a@b.com', full_name: 'Jane', created_at: '2026-01-01T00:00:00Z' }

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/dashboard" element={<h1>Dashboard page</h1>} />
        <Route path="/login" element={<h1>Login page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function fill(values: { name?: string; email?: string; password?: string; confirm?: string }) {
  if (values.name) await userEvent.type(screen.getByLabelText('Full name (optional)'), values.name)
  if (values.email) await userEvent.type(screen.getByLabelText('Email'), values.email)
  if (values.password) await userEvent.type(screen.getByLabelText('Password'), values.password)
  if (values.confirm) await userEvent.type(screen.getByLabelText('Confirm password'), values.confirm)
}

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Create account' }))

describe('RegisterPage', () => {
  beforeEach(() => {
    mockRegister.mockReset()
    toastError.mockReset()
  })

  it('validates email, password length and confirmation', async () => {
    renderRegister()
    await fill({ email: 'not-an-email', password: 'short', confirm: 'different' })
    await submit()
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument()
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('rejects mismatched passwords', async () => {
    renderRegister()
    await fill({ email: 'a@b.com', password: 'password123', confirm: 'password124' })
    await submit()
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('registers and redirects to the dashboard', async () => {
    mockRegister.mockResolvedValue(USER)
    renderRegister()
    await fill({ name: ' Jane ', email: 'a@b.com', password: 'password123', confirm: 'password123' })
    await submit()
    await waitFor(() =>
      expect(mockRegister).toHaveBeenCalledWith({
        email: 'a@b.com',
        password: 'password123',
        full_name: 'Jane',
      }),
    )
    expect(await screen.findByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument()
  })

  it('sends null full_name when the name is left empty', async () => {
    mockRegister.mockResolvedValue(USER)
    renderRegister()
    await fill({ email: 'a@b.com', password: 'password123', confirm: 'password123' })
    await submit()
    await waitFor(() =>
      expect(mockRegister).toHaveBeenCalledWith({
        email: 'a@b.com',
        password: 'password123',
        full_name: null,
      }),
    )
  })

  it('shows a toast when the email is already registered', async () => {
    const headers = new AxiosHeaders()
    mockRegister.mockRejectedValue(
      new AxiosError('Conflict', 'ERR_BAD_REQUEST', { headers }, null, {
        status: 409,
        statusText: '',
        headers: {},
        config: { headers },
        data: { detail: 'An account with this email already exists' },
      }),
    )
    renderRegister()
    await fill({ email: 'a@b.com', password: 'password123', confirm: 'password123' })
    await submit()
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('An account with this email already exists'),
    )
  })

  it('links to the login page', async () => {
    renderRegister()
    await userEvent.click(screen.getByRole('link', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { name: 'Login page' })).toBeInTheDocument()
  })
})
