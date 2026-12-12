import { SENTIMENT_LABELS, type ResponseListParams, type SentimentLabel } from '@/types/api'

export type ResponseFilters = Pick<ResponseListParams, 'sentiment' | 'date_from' | 'date_to' | 'min_rating' | 'q'>

export function hasActiveFilters(f: ResponseFilters): boolean {
  return Boolean(f.sentiment || f.date_from || f.date_to || f.min_rating || f.q)
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Read filters + page from URL search params (ignores invalid values). */
export function filtersFromSearchParams(params: URLSearchParams): { filters: ResponseFilters; page: number } {
  const sentiment = params.get('sentiment')
  const dateFrom = params.get('date_from')
  const dateTo = params.get('date_to')
  const minRating = Number(params.get('min_rating'))
  const page = Number(params.get('page'))
  const q = params.get('q')?.trim()
  return {
    filters: {
      sentiment: SENTIMENT_LABELS.includes(sentiment as SentimentLabel) ? (sentiment as SentimentLabel) : undefined,
      date_from: dateFrom && DATE_RE.test(dateFrom) ? dateFrom : undefined,
      date_to: dateTo && DATE_RE.test(dateTo) ? dateTo : undefined,
      min_rating: Number.isInteger(minRating) && minRating >= 1 && minRating <= 5 ? minRating : undefined,
      q: q || undefined,
    },
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

/** Inverse of filtersFromSearchParams; empty values are omitted. */
export function filtersToSearchParams(filters: ResponseFilters, page: number): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  if (page > 1) params.set('page', String(page))
  return params
}
