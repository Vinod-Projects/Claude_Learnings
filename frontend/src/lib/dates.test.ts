import { describe, expect, it } from 'vitest'
import { addUtcDays, toISODate, utcToday } from '@/lib/dates'
import { presetRange } from '@/services/analyticsService'

describe('UTC date helpers', () => {
  it('uses the UTC calendar day, not the local one', () => {
    // 23:30 in New York on Dec 12 is already Dec 13 in UTC (and vice versa for Asia).
    expect(utcToday(new Date('2026-12-12T23:30:00-05:00'))).toBe('2026-12-13')
    expect(utcToday(new Date('2026-12-13T01:00:00+05:30'))).toBe('2026-12-12')
    expect(toISODate(new Date('2026-06-01T00:00:00Z'))).toBe('2026-06-01')
  })

  it('shifts dates across month and year boundaries', () => {
    expect(addUtcDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addUtcDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addUtcDays('2026-06-10', 0)).toBe('2026-06-10')
  })

  it('dashboard presets end on the same UTC "today"', () => {
    const now = new Date('2026-12-12T23:30:00-05:00')
    expect(presetRange(7, now)).toEqual({ date_from: '2026-12-07', date_to: utcToday(now) })
    expect(presetRange(1, now)).toEqual({ date_from: '2026-12-13', date_to: '2026-12-13' })
  })
})
