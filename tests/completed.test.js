import { describe, expect, it } from 'vitest'
import { bestDay, chartBuckets, countBetween, longestStreak, periodRange } from '@/utils/completed'

// 2026-12-27 is a Sunday.
const TODAY = '2026-12-27'

describe('completed page maths', () => {
  it('works out each period', () => {
    expect(periodRange('week', TODAY, { weekStartsOn: 1 })).toEqual({ start: '2026-12-21', end: '2026-12-27' })
    expect(periodRange('month', TODAY)).toEqual({ start: '2026-12-01', end: '2026-12-31' })
    expect(periodRange('year', TODAY)).toEqual({ start: '2026-01-01', end: '2026-12-31' })
    expect(periodRange('all', TODAY, { first: '2025-03-04' })).toEqual({ start: '2025-03-04', end: TODAY })
    expect(periodRange('all', TODAY)).toEqual({ start: TODAY, end: TODAY })
    // Custom ranges given backwards are swapped.
    expect(periodRange('custom', TODAY, { custom: { start: '2026-12-10', end: '2026-12-01' } })).toEqual({ start: '2026-12-01', end: '2026-12-10' })
  })

  it('picks a sensible chart unit', () => {
    expect(chartBuckets('2026-12-21', '2026-12-27').buckets).toHaveLength(7)
    expect(chartBuckets('2026-12-01', '2026-12-31').unit).toBe('day')
    const y = chartBuckets('2026-01-01', '2026-12-31')
    expect(y.unit).toBe('month')
    expect(y.buckets).toHaveLength(12)
    expect(y.buckets[1]).toEqual({ start: '2026-02-01', end: '2026-02-28' })
    expect(chartBuckets('2026-10-01', '2026-12-31').unit).toBe('week')
    expect(chartBuckets('2020-05-10', '2026-12-27').unit).toBe('year')
    // First bucket is clipped to the range.
    expect(chartBuckets('2020-05-10', '2026-12-27').buckets[0].start).toBe('2020-05-10')
  })

  it('counts, finds the best day and the longest streak', () => {
    const byDay = new Map([
      ['2026-12-20', 2],
      ['2026-12-21', 5],
      ['2026-12-22', 1],
      ['2026-12-24', 3],
    ])
    expect(countBetween(byDay, '2026-12-21', '2026-12-27')).toBe(9)
    expect(bestDay(byDay, '2026-12-21', '2026-12-27')).toEqual({ date: '2026-12-21', count: 5 })
    expect(bestDay(byDay, '2026-12-25', '2026-12-27')).toBeNull()
    expect(longestStreak(byDay, '2026-12-01', '2026-12-31')).toBe(3)
    expect(longestStreak(byDay, '2026-12-21', '2026-12-31')).toBe(2)
  })
})
