const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** "Dec 12, 2026, 4:05 PM" in the viewer's locale; empty string for invalid input. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : dateTime.format(d)
}

export function formatScore(score: number): string {
  return `${score > 0 ? '+' : ''}${score.toFixed(2)}`
}
