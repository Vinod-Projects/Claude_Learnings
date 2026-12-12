import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '@/context/AuthContext'
import { routes } from '@/routes'

/** Lazy page chunks can take over a second to load on a cold run; don't rely on findBy's 1 s default. */
const LAZY = { timeout: 5000 }

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return router
}

describe('routing (signed out)', { timeout: 15_000 }, () => {
  it('redirects / to the login page', async () => {
    const router = renderAt('/')
    expect(await screen.findByRole('heading', { name: 'Log in' }, LAZY)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('redirects protected pages to the login page', async () => {
    const router = renderAt('/forms/5/edit')
    expect(await screen.findByRole('heading', { name: 'Log in' }, LAZY)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('renders public form routes without auth or app chrome', async () => {
    renderAt('/f/abc123')
    expect(await screen.findByRole('heading', { name: 'Feedback form' }, LAZY)).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('shows the not-found page for unknown routes', async () => {
    renderAt('/does-not-exist')
    expect(await screen.findByText('Page not found', undefined, LAZY)).toBeInTheDocument()
  })
})
