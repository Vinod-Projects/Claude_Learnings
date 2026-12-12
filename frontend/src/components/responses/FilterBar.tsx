import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { utcToday } from '@/lib/dates'
import { SENTIMENT_LABEL_TEXT } from '@/lib/sentiment'
import { hasActiveFilters, type ResponseFilters } from '@/components/responses/filters'
import { SENTIMENT_LABELS, type SentimentLabel } from '@/types/api'

export interface FilterBarProps {
  value: ResponseFilters
  onChange: (value: ResponseFilters) => void
  /** Search debounce in ms (default 350). */
  debounceMs?: number
}

const CONTROL =
  'h-9 w-full rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

/**
 * Sentiment / date range / min rating / text search filters for the responses table.
 * The search box is local (debounced) state; remount with a new `key` to reset it externally.
 */
export function FilterBar({ value, onChange, debounceMs = 350 }: FilterBarProps) {
  const [search, setSearch] = useState(value.q ?? '')
  // The API filters by UTC day, so "today" (the latest pickable date) is the UTC date too.
  const [today] = useState(utcToday)
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  })

  useEffect(() => {
    const trimmed = search.trim()
    if (trimmed === (latest.current.q ?? '')) return
    const timer = window.setTimeout(() => {
      onChange({ ...latest.current, q: trimmed || undefined })
    }, debounceMs)
    return () => window.clearTimeout(timer)
  }, [search, debounceMs, onChange])

  function update(patch: Partial<ResponseFilters>) {
    onChange({ ...value, ...patch })
  }

  return (
    <div className="grid gap-3 rounded-2xl border border-border bg-white/80 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] lg:items-end">
      <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
        <label htmlFor="filter-q" className="text-xs font-medium text-muted-foreground">
          Search answers
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            id="filter-q"
            type="search"
            placeholder="e.g. wait time"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${CONTROL} pl-9`}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="filter-sentiment" className="text-xs font-medium text-muted-foreground">
          Sentiment
        </label>
        <select
          id="filter-sentiment"
          value={value.sentiment ?? ''}
          onChange={(e) => update({ sentiment: (e.target.value || undefined) as SentimentLabel | undefined })}
          className={CONTROL}
        >
          <option value="">All</option>
          {SENTIMENT_LABELS.map((label) => (
            <option key={label} value={label}>
              {SENTIMENT_LABEL_TEXT[label]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="filter-from" className="text-xs font-medium text-muted-foreground">
          From
        </label>
        <input
          id="filter-from"
          type="date"
          value={value.date_from ?? ''}
          max={value.date_to ?? today}
          aria-describedby="filter-dates-hint"
          onChange={(e) => update({ date_from: e.target.value || undefined })}
          className={CONTROL}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="filter-to" className="text-xs font-medium text-muted-foreground">
          To
        </label>
        <input
          id="filter-to"
          type="date"
          value={value.date_to ?? ''}
          min={value.date_from}
          max={today}
          aria-describedby="filter-dates-hint"
          onChange={(e) => update({ date_to: e.target.value || undefined })}
          className={CONTROL}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="filter-rating" className="text-xs font-medium text-muted-foreground">
          Min rating
        </label>
        <select
          id="filter-rating"
          value={value.min_rating ?? ''}
          onChange={(e) => update({ min_rating: e.target.value ? Number(e.target.value) : undefined })}
          className={CONTROL}
        >
          <option value="">Any</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}+ stars
            </option>
          ))}
        </select>
      </div>
      <Button
        variant="ghost"
        className="h-9"
        disabled={!hasActiveFilters(value) && !search}
        onClick={() => {
          setSearch('')
          onChange({})
        }}
      >
        <X aria-hidden="true" />
        Clear
      </Button>
      <p id="filter-dates-hint" className="-mt-1 text-xs text-muted-foreground sm:col-span-2 lg:col-span-6">
        Dates are in UTC.
      </p>
    </div>
  )
}

export default FilterBar
