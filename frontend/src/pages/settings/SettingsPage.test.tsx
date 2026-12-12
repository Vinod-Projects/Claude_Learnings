import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import SettingsPage from '@/pages/settings/SettingsPage'

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      email: 'owner@example.com',
      full_name: 'Olivia Owner',
      created_at: '2026-01-15T00:00:00Z',
    },
  }),
}))

describe('SettingsPage', () => {
  it('shows the account summary, AI note and data note', () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByText('owner@example.com')).toBeInTheDocument()
    expect(screen.getByText('Olivia Owner')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Edit profile/ })).toHaveAttribute('href', '/profile')
    expect(screen.getByText(/analysed by Claude; ratings-only responses are classified from the score/)).toBeInTheDocument()
    expect(screen.getByText(/salted hash of IP addresses, never the raw IP/)).toBeInTheDocument()
  })
})
