import { describe, expect, it } from 'vitest'
import { isActivelyPending, pendingSince, STUCK_PENDING_MS } from '@/hooks/useResponses'

const NOW = Date.parse('2026-12-12T12:00:00Z')
const at = (minutesBefore: number) => new Date(NOW - minutesBefore * 60_000).toISOString()

describe('pending-analysis polling cap', () => {
  it('keeps polling responses pending for up to 10 minutes', () => {
    expect(STUCK_PENDING_MS).toBe(10 * 60_000)
    expect(isActivelyPending({ id: 1, submitted_at: at(0), sentiment_status: 'pending' }, NOW)).toBe(true)
    expect(isActivelyPending({ id: 1, submitted_at: at(10), sentiment_status: 'pending' }, NOW)).toBe(true)
  })

  it('stops polling responses pending for more than 10 minutes', () => {
    expect(isActivelyPending({ id: 1, submitted_at: at(11), sentiment_status: 'pending' }, NOW)).toBe(false)
  })

  it('never polls finished responses', () => {
    expect(isActivelyPending({ id: 1, submitted_at: at(0), sentiment_status: 'completed' }, NOW)).toBe(false)
    expect(isActivelyPending({ id: 1, submitted_at: at(0), sentiment_status: 'failed' }, NOW)).toBe(false)
  })

  it('measures from submitted_at', () => {
    expect(pendingSince({ id: 99, submitted_at: at(5) })).toBe(NOW - 5 * 60_000)
  })
})
