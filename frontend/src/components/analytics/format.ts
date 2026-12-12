/** Pure formatting helpers for the analytics dashboard. */

export interface NpsBand {
  label: string
  /** Tailwind classes for the band pill (text stays legible; colour is not the only cue). */
  className: string
}

/** Standard NPS bands: < 0 needs work, 0-29 good, 30-69 great, >= 70 excellent. */
export function npsBand(nps: number | null): NpsBand | null {
  if (nps === null) return null
  if (nps >= 70) return { label: 'Excellent', className: 'bg-green-50 text-green-700 ring-green-600/20' }
  if (nps >= 30) return { label: 'Great', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' }
  if (nps >= 0) return { label: 'Good', className: 'bg-amber-50 text-amber-800 ring-amber-600/20' }
  return { label: 'Needs work', className: 'bg-red-50 text-red-700 ring-red-600/20' }
}

export function formatNumber(value: number): string {
  return value.toLocaleString()
}

/** "+12.5%" / "-3%" / "0%". */
export function formatChangePct(value: number): string {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`
}

export function formatPct(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`
}

export function formatRating(value: number | null): string {
  return value === null ? '—' : value.toFixed(2)
}
