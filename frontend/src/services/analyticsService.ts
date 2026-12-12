import api from '@/lib/api'
import { addUtcDays, utcToday } from '@/lib/dates'
import type {
  AnalyticsOverview,
  AnalyticsParams,
  AnalyticsTopics,
  AnalyticsTrends,
  FormSummary,
  RecentNegativeParams,
  ResponseSummary,
} from '@/types/api'

/** Drop undefined params so they never reach the query string. */
function clean<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  ) as Partial<T>
}

export const analyticsService = {
  /** GET /analytics/overview */
  async getOverview(params: AnalyticsParams): Promise<AnalyticsOverview> {
    const { data } = await api.get<AnalyticsOverview>('/analytics/overview', { params: clean(params) })
    return data
  },

  /** GET /analytics/trends — one zero-filled point per day. */
  async getTrends(params: AnalyticsParams): Promise<AnalyticsTrends> {
    const { data } = await api.get<AnalyticsTrends>('/analytics/trends', { params: clean(params) })
    return data
  },

  /** GET /analytics/topics — top 10 topics. */
  async getTopics(params: AnalyticsParams): Promise<AnalyticsTopics> {
    const { data } = await api.get<AnalyticsTopics>('/analytics/topics', { params: clean(params) })
    return data
  },

  /** GET /analytics/recent-negative — newest negative responses. */
  async getRecentNegative(params: RecentNegativeParams): Promise<ResponseSummary[]> {
    const { data } = await api.get<ResponseSummary[]>('/analytics/recent-negative', {
      params: clean(params),
    })
    return data
  },

  /** GET /forms — for the dashboard form selector (kept here to stay independent of the Forms module). */
  async listForms(): Promise<FormSummary[]> {
    const { data } = await api.get<FormSummary[]>('/forms')
    return data
  },
}

/* ------------------------------------------------------------------ */
/* Date range helpers                                                 */
/* ------------------------------------------------------------------ */

export type RangePreset = '7d' | '30d' | '90d' | 'custom'

export const RANGE_PRESET_DAYS: Record<Exclude<RangePreset, 'custom'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
}

/** Max range the API accepts (inclusive days). */
export const MAX_RANGE_DAYS = 366

/** Inclusive range ending today (UTC) covering `days` days. */
export function presetRange(days: number, today: Date = new Date()): { date_from: string; date_to: string } {
  const end = utcToday(today)
  return { date_from: addUtcDays(end, -(days - 1)), date_to: end }
}

/** Inclusive day count between two ISO dates (NaN if invalid). */
export function rangeLengthDays(dateFrom: string, dateTo: string): number {
  const from = Date.parse(`${dateFrom}T00:00:00Z`)
  const to = Date.parse(`${dateTo}T00:00:00Z`)
  return Math.round((to - from) / 86_400_000) + 1
}

/** "2026-06-01" → "Jun 1" (UTC, so the label matches the API's day bucket). */
export function formatShortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

export default analyticsService
