import { CalendarRange } from 'lucide-react'
import { useId } from 'react'
import { cn } from '@/lib/utils'
import type { RangePreset } from '@/services/analyticsService'
import type { FormSummary } from '@/types/api'

export interface DashboardFiltersValue {
  formId: number | undefined
  preset: RangePreset
  /** Custom range (ISO dates), used when preset === 'custom'. */
  customFrom: string
  customTo: string
}

export interface DashboardFiltersProps {
  forms: FormSummary[]
  value: DashboardFiltersValue
  onChange: (value: DashboardFiltersValue) => void
  /** Validation message for the custom range. */
  rangeError?: string | null
}

const PRESETS: { value: RangePreset; label: string; long: string }[] = [
  { value: '7d', label: '7d', long: 'Last 7 days' },
  { value: '30d', label: '30d', long: 'Last 30 days' },
  { value: '90d', label: '90d', long: 'Last 90 days' },
  { value: 'custom', label: 'Custom', long: 'Custom range' },
]

const controlClass =
  'h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

/** Form selector + date range presets (7d / 30d / 90d) + custom range, in one row. */
export function DashboardFilters({ forms, value, onChange, rangeError }: DashboardFiltersProps) {
  const id = useId()
  const set = (patch: Partial<DashboardFiltersValue>) => onChange({ ...value, ...patch })

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
      <div className="flex items-center gap-2">
        <label htmlFor={`${id}-form`} className="text-sm font-medium text-muted-foreground">
          Form
        </label>
        <select
          id={`${id}-form`}
          className={cn(controlClass, 'min-w-0 flex-1 lg:w-64 lg:flex-none')}
          value={value.formId ?? ''}
          onChange={(e) => set({ formId: e.target.value ? Number(e.target.value) : undefined })}
        >
          <option value="">All forms</option>
          {forms.map((f) => (
            <option key={f.id} value={f.id}>
              {f.title}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div role="group" aria-label="Date range" className="inline-flex rounded-lg bg-muted p-1">
          {PRESETS.map((p) => {
            const active = value.preset === p.value
            return (
              <button
                key={p.value}
                type="button"
                aria-pressed={active}
                aria-label={p.long}
                onClick={() => set({ preset: p.value })}
                className={cn(
                  'h-7 flex-1 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  active ? 'bg-white text-indigo-700 shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {p.label}
              </button>
            )
          })}
        </div>

        {value.preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <CalendarRange className="size-4 text-muted-foreground" aria-hidden="true" />
            <label className="sr-only" htmlFor={`${id}-from`}>
              From date
            </label>
            <input
              id={`${id}-from`}
              type="date"
              className={controlClass}
              value={value.customFrom}
              max={value.customTo || undefined}
              onChange={(e) => set({ customFrom: e.target.value })}
              aria-invalid={Boolean(rangeError) || undefined}
              aria-describedby={`${id}-utc`}
            />
            <span className="text-sm text-muted-foreground" aria-hidden="true">
              to
            </span>
            <label className="sr-only" htmlFor={`${id}-to`}>
              To date
            </label>
            <input
              id={`${id}-to`}
              type="date"
              className={controlClass}
              value={value.customTo}
              min={value.customFrom || undefined}
              onChange={(e) => set({ customTo: e.target.value })}
              aria-invalid={Boolean(rangeError) || undefined}
              aria-describedby={`${id}-utc`}
            />
            <span id={`${id}-utc`} className="text-xs text-muted-foreground">
              Dates are in UTC
            </span>
          </div>
        )}
      </div>
      {rangeError && (
        <p role="alert" className="text-sm text-red-700 lg:basis-full">
          {rangeError}
        </p>
      )}
    </div>
  )
}

export default DashboardFilters
