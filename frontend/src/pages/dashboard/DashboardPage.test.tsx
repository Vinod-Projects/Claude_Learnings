import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import DashboardPage from '@/pages/dashboard/DashboardPage'
import { analyticsService, presetRange } from '@/services/analyticsService'
import type { AnalyticsOverview, AnalyticsTrends, FormSummary, ResponseSummary } from '@/types/api'

vi.mock('@/services/analyticsService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/analyticsService')>()
  return {
    ...actual,
    analyticsService: {
      getOverview: vi.fn(),
      getTrends: vi.fn(),
      getTopics: vi.fn(),
      getRecentNegative: vi.fn(),
      listForms: vi.fn(),
    },
  }
})

const service = vi.mocked(analyticsService)

beforeAll(() => {
  // Recharts' ResponsiveContainer needs ResizeObserver, which jsdom lacks.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

function makeForm(overrides: Partial<FormSummary> = {}): FormSummary {
  return {
    id: 1,
    public_id: 'abc123',
    title: 'Cafe feedback',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    question_count: 3,
    response_count: 42,
    last_response_at: '2026-06-01T10:00:00Z',
    ...overrides,
  }
}

const OVERVIEW: AnalyticsOverview = {
  total_responses: 42,
  avg_rating: 4.21,
  nps: 40,
  positive_pct: 62.5,
  sentiment_counts: { positive: 25, neutral: 8, negative: 5, mixed: 2, unanalyzed: 2 },
  responses_change_pct: 25,
}

const TRENDS: AnalyticsTrends = {
  points: [
    { date: '2026-06-01', responses: 2, positive: 1, neutral: 0, negative: 1, mixed: 0, avg_rating: 3.5 },
    { date: '2026-06-02', responses: 0, positive: 0, neutral: 0, negative: 0, mixed: 0, avg_rating: null },
  ],
}

const NEGATIVE: ResponseSummary = {
  id: 9,
  form_id: 1,
  form_title: 'Cafe feedback',
  submitted_at: '2026-06-01T10:00:00Z',
  source: 'qr',
  respondent_name: null,
  sentiment_status: 'completed',
  sentiment_label: 'negative',
  sentiment_score: -0.8,
  sentiment_summary: 'Unhappy with wait time',
  rating: 2,
  nps: 3,
  excerpt: 'The coffee took 25 minutes to arrive',
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  service.listForms.mockResolvedValue([makeForm(), makeForm({ id: 2, title: 'Shop survey', response_count: 0 })])
  service.getOverview.mockResolvedValue(OVERVIEW)
  service.getTrends.mockResolvedValue(TRENDS)
  service.getTopics.mockResolvedValue({
    topics: [{ topic: 'coffee', count: 12, positive: 9, neutral: 1, negative: 2, mixed: 0 }],
  })
  service.getRecentNegative.mockResolvedValue([NEGATIVE])
})

describe('DashboardPage', () => {
  it('renders the headline stats, sentiment and recent negative feedback', async () => {
    renderPage()

    const stat = (name: string) => within(screen.getByRole('group', { name }))
    await screen.findByText('62.5%')
    expect(stat('Responses').getByText('42')).toBeInTheDocument()
    expect(stat('Responses').getByText('+25%')).toBeInTheDocument()
    expect(stat('Avg rating').getByText('4.21')).toBeInTheDocument()
    expect(stat('NPS').getByText('40')).toBeInTheDocument()
    expect(stat('NPS').getByText('Great')).toBeInTheDocument()
    expect(stat('% Positive').getByText('62.5%')).toBeInTheDocument()

    const breakdown = screen.getByRole('list', { name: 'Sentiment breakdown' })
    expect(within(breakdown).getByText('Positive')).toBeInTheDocument()
    expect(within(breakdown).getByText('25')).toBeInTheDocument()
    expect(within(breakdown).getByText('Not analysed yet')).toBeInTheDocument()

    const link = await screen.findByRole('link', { name: /The coffee took 25 minutes/ })
    expect(link).toHaveAttribute('href', '/responses/9')

    // Default range: last 30 days, all forms.
    expect(service.getOverview).toHaveBeenCalledWith(presetRange(30))
    expect(service.getRecentNegative).toHaveBeenCalledWith({ ...presetRange(30), limit: 5 })
    expect(screen.getByRole('option', { name: 'Shop survey' })).toBeInTheDocument()
  })

  it('shows an empty state with a create CTA when there are no forms', async () => {
    service.listForms.mockResolvedValue([])
    renderPage()

    expect(await screen.findByText('Create your first feedback form')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Create a form/ })).toHaveAttribute('href', '/forms/new')
    expect(service.getOverview).not.toHaveBeenCalled()
  })

  it('shows a share CTA when forms have no responses yet', async () => {
    service.listForms.mockResolvedValue([makeForm({ id: 5, title: 'New form', response_count: 0 })])
    renderPage()

    expect(await screen.findByText('No responses yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Share/ })).toHaveAttribute('href', '/forms/5/share')
    expect(service.getOverview).not.toHaveBeenCalled()
  })

  it('refetches with new params when the date preset or form changes', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('62.5%')

    await user.click(screen.getByRole('button', { name: 'Last 7 days' }))
    await waitFor(() => expect(service.getOverview).toHaveBeenCalledWith(presetRange(7)))
    expect(service.getTrends).toHaveBeenCalledWith(presetRange(7))
    expect(service.getTopics).toHaveBeenCalledWith(presetRange(7))
    expect(screen.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute('aria-pressed', 'true')

    await user.selectOptions(screen.getByLabelText('Form'), '1')
    await waitFor(() =>
      expect(service.getOverview).toHaveBeenCalledWith({ ...presetRange(7), form_id: 1 }),
    )
  })

  it('applies a custom range only when it is valid', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('62.5%')

    await user.click(screen.getByRole('button', { name: 'Custom range' }))
    const from = screen.getByLabelText('From date')
    const to = screen.getByLabelText('To date')
    expect(from).toHaveAccessibleDescription('Dates are in UTC')
    expect(to).toHaveAccessibleDescription('Dates are in UTC')

    await user.clear(from)
    await user.type(from, '2026-06-01')
    await user.clear(to)
    await user.type(to, '2026-06-10')
    await waitFor(() =>
      expect(service.getOverview).toHaveBeenCalledWith({ date_from: '2026-06-01', date_to: '2026-06-10' }),
    )

    service.getOverview.mockClear()
    await user.clear(to)
    await user.type(to, '2026-05-01')
    expect(await screen.findByRole('alert')).toHaveTextContent('start date must be on or before')
    expect(service.getOverview).not.toHaveBeenCalledWith({ date_from: '2026-06-01', date_to: '2026-05-01' })
  })
})
