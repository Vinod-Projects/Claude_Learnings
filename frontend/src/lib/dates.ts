/**
 * Calendar-date helpers. The API treats `date_from` / `date_to` as UTC days, so every
 * "today" and day arithmetic in the UI is done in UTC too (not the browser's time zone).
 */

/** Format a Date as an ISO calendar date in UTC ("2026-06-01"). */
export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Today's date in UTC as "YYYY-MM-DD". */
export function utcToday(now: Date = new Date()): string {
  return toISODate(now)
}

/** Shift an ISO date ("YYYY-MM-DD") by whole days, in UTC. */
export function addUtcDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return toISODate(d)
}
