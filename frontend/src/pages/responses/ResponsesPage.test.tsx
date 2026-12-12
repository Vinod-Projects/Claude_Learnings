import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { utcToday } from '@/lib/dates'
import ResponsesPage from '@/pages/responses/ResponsesPage'
import { formsService } from '@/services/formsService'
import { responsesService } from '@/services/responsesService'
import type { Form, ResponseList, ResponseSummary } from '@/types/api'

vi.mock('@/services/responsesService', () => ({
  responsesService: { list: vi.fn(), get: vi.fn(), remove: vi.fn(), reanalyze: vi.fn() },
}))
vi.mock('@/services/formsService', () => ({
  formsService: { get: vi.fn() },
}))

const list = vi.mocked(responsesService.list)
const getForm = vi.mocked(formsService.get)

const FORM = { id: 7, title: 'Cafe feedback', questions: [] } as unknown as Form

function row(overrides: Partial<ResponseSummary>): ResponseSummary {
  return {
    id: 1,
    form_id: 7,
    form_title: 'Cafe feedback',
    submitted_at: '2026-12-10T10:00:00Z',
    source: 'qr',
    respondent_name: null,
    sentiment_status: 'completed',
    sentiment_label: 'positive',
    sentiment_score: 0.8,
    sentiment_summary: null,
    rating: 5,
    nps: 9,
    excerpt: 'Lovely coffee and friendly staff',
    ...overrides,
  }
}

function page(items: ResponseSummary[], total = items.length): ResponseList {
  return { items, total, page: 1, page_size: 20 }
}

function renderPage(path = '/forms/7/responses') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/forms/:id/responses" element={<ResponsesPage />} />
          <Route path="/responses/:id" element={<h1>Detail page</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.clearAllMocks())

describe('ResponsesPage', () => {
  it('renders rows with score, excerpt, sentiment and source', async () => {
    getForm.mockResolvedValue(FORM)
    list.mockResolvedValue(
      page([
        row({ id: 1 }),
        row({
          id: 2,
          rating: 1,
          nps: null,
          excerpt: 'Slow service',
          sentiment_label: 'negative',
          source: 'link',
        }),
        row({ id: 3, rating: null, nps: null, excerpt: null, sentiment_status: 'pending', sentiment_label: null }),
      ]),
    )
    renderPage()
    expect(await screen.findByText('Lovely coffee and friendly staff')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Cafe feedback' })).toBeInTheDocument()
    expect(screen.getByText('Slow service')).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Positive')).toBeInTheDocument()
    expect(within(table).getByText('Negative')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Analyzing')
    expect(screen.getByLabelText('Rating 5 of 5')).toBeInTheDocument()
    expect(screen.getByText('NPS 9')).toBeInTheDocument()
    expect(screen.getByText('No written feedback')).toBeInTheDocument()
    expect(screen.getByText('3 responses')).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith(7, { page: 1, page_size: 20 })
  })

  it('applies filters and debounced search', async () => {
    getForm.mockResolvedValue(FORM)
    list.mockResolvedValue(page([row({})]))
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Lovely coffee and friendly staff')

    await user.selectOptions(screen.getByLabelText('Sentiment'), 'negative')
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(7, expect.objectContaining({ sentiment: 'negative', page: 1 })),
    )

    await user.selectOptions(screen.getByLabelText('Min rating'), '4')
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(7, expect.objectContaining({ sentiment: 'negative', min_rating: 4 })),
    )

    await user.type(screen.getByLabelText('Search answers'), 'wait time')
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(7, expect.objectContaining({ q: 'wait time' })))
    // Debounced: no request for partial terms.
    expect(list.mock.calls.some(([, params]) => params?.q === 'w')).toBe(false)
  })

  it('reads filters from the URL', async () => {
    getForm.mockResolvedValue(FORM)
    list.mockResolvedValue(page([row({})]))
    renderPage('/forms/7/responses?sentiment=mixed&date_from=2026-12-01&page=2')
    await screen.findByText('Lovely coffee and friendly staff')
    expect(list).toHaveBeenCalledWith(7, {
      sentiment: 'mixed',
      date_from: '2026-12-01',
      date_to: undefined,
      min_rating: undefined,
      q: undefined,
      page: 2,
      page_size: 20,
    })
    expect(screen.getByLabelText('Sentiment')).toHaveValue('mixed')
    // Date filters are UTC days: say so, and don't allow picking past UTC "today".
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-01')
    expect(screen.getByLabelText('From')).toHaveAccessibleDescription('Dates are in UTC.')
    expect(screen.getByLabelText('To')).toHaveAccessibleDescription('Dates are in UTC.')
    expect(screen.getByLabelText('To')).toHaveAttribute('max', utcToday())
  })

  it('shows an empty state linking to the share page', async () => {
    getForm.mockResolvedValue(FORM)
    list.mockResolvedValue(page([]))
    renderPage()
    expect(await screen.findByText('No responses yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Share this form' })).toHaveAttribute('href', '/forms/7/share')
  })

  it('opens the detail page when a row is clicked', async () => {
    getForm.mockResolvedValue(FORM)
    list.mockResolvedValue(page([row({ id: 42 })]))
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByText('Lovely coffee and friendly staff'))
    expect(await screen.findByRole('heading', { name: 'Detail page' })).toBeInTheDocument()
  })
})
