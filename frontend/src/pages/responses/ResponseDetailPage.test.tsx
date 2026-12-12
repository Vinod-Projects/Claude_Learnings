import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ResponseDetailPage from '@/pages/responses/ResponseDetailPage'
import { responsesService } from '@/services/responsesService'
import type { ResponseDetail } from '@/types/api'

vi.mock('@/services/responsesService', () => ({
  responsesService: { list: vi.fn(), get: vi.fn(), remove: vi.fn(), reanalyze: vi.fn() },
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const get = vi.mocked(responsesService.get)
const reanalyze = vi.mocked(responsesService.reanalyze)

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString()

function detail(overrides: Partial<ResponseDetail> = {}): ResponseDetail {
  return {
    id: 9,
    form_id: 7,
    form_title: 'Cafe feedback',
    submitted_at: minutesAgo(1),
    source: 'link',
    respondent_name: null,
    respondent_email: null,
    sentiment_status: 'completed',
    sentiment_label: 'positive',
    sentiment_score: 0.7,
    sentiment_summary: 'Happy customer',
    key_topics: ['coffee'],
    analyzed_at: minutesAgo(1),
    rating: 5,
    nps: null,
    excerpt: 'Great coffee',
    answers: [],
    ...overrides,
  }
}

const PENDING = { sentiment_status: 'pending', sentiment_label: null, sentiment_score: null, sentiment_summary: null, key_topics: null, analyzed_at: null } as const

function httpError(status: number, detailText: string): AxiosError {
  return new AxiosError('fail', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { detail: detailText },
  })
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/responses/9']}>
        <Routes>
          <Route path="/responses/:id" element={<ResponseDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.clearAllMocks())

describe('ResponseDetailPage', () => {
  it('shows a spinner while a recent analysis is pending', async () => {
    get.mockResolvedValue(detail({ ...PENDING, submitted_at: minutesAgo(1) }))
    renderPage()
    expect(await screen.findByText(/Analysis in progress/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Analyzing…' })).toBeDisabled()
    expect(screen.queryByText(/taking longer than usual/)).not.toBeInTheDocument()
  })

  it('stops spinning for an analysis pending over 10 minutes and offers Re-analyze', async () => {
    get.mockResolvedValue(detail({ ...PENDING, id: 10, submitted_at: minutesAgo(30) }))
    reanalyze.mockResolvedValue(detail({ ...PENDING, id: 10, submitted_at: minutesAgo(30) }))
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('Analysis is taking longer than usual — try Re-analyze.')).toBeInTheDocument()
    expect(screen.getByText('Delayed')).toBeInTheDocument()
    expect(screen.queryByText(/Analysis in progress/)).not.toBeInTheDocument()

    // Re-analyzing restarts the clock: back to "in progress" even though submitted_at is old.
    await user.click(screen.getByRole('button', { name: 'Re-analyze' }))
    expect(await screen.findByText(/Analysis in progress/)).toBeInTheDocument()
    expect(screen.queryByText(/taking longer than usual/)).not.toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith('Re-analysis started')
  })

  it('shows 409 "already in progress" as an info toast, not an error', async () => {
    get.mockResolvedValue(detail())
    reanalyze.mockRejectedValue(httpError(409, 'Analysis already in progress'))
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Re-analyze' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Analysis already in progress'))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('shows other re-analyze failures as errors', async () => {
    get.mockResolvedValue(detail())
    reanalyze.mockRejectedValue(httpError(500, 'Boom'))
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Re-analyze' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Boom'))
    expect(toast.info).not.toHaveBeenCalled()
  })
})
