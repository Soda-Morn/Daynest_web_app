import { addDays, addMonths, diffDays, startOfMonth, startOfWeek } from './date'

/**
 * Completed page maths: the selected period and the chart's buckets. Pure, so
 * they are easy to test. Counts come from `completionsByDay` (useStats).
 */

export const PERIODS = ['week', 'month', 'year', 'all', 'custom']

/**
 * The whole period containing `today` (its end may be in the future: the chart
 * shows the full week/month/year). "all" starts at the first completion.
 */
export function periodRange(period, today, { weekStartsOn = 0, first = null, custom = null } = {}) {
  switch (period) {
    case 'week': {
      const start = startOfWeek(today, weekStartsOn)
      return { start, end: addDays(start, 6) }
    }
    case 'month': {
      const start = startOfMonth(today)
      return { start, end: addDays(addMonths(start, 1), -1) }
    }
    case 'year':
      return { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` }
    case 'custom': {
      let s = custom?.start || today
      let e = custom?.end || s
      if (s > e) [s, e] = [e, s]
      return { start: s, end: e }
    }
    default:
      return { start: first && first < today ? first : today, end: today }
  }
}

/**
 * Chart buckets for a range: days up to a month, weeks up to ~6 months,
 * months up to 3 years, then years. Each bucket is clipped to the range.
 */
export function chartBuckets(start, end) {
  const days = diffDays(start, end) + 1
  const unit = days <= 31 ? 'day' : days <= 183 ? 'week' : days <= 1096 ? 'month' : 'year'
  const step = { day: (d) => addDays(d, 1), week: (d) => addDays(d, 7), month: (d) => addMonths(d, 1), year: (d) => addMonths(d, 12) }[unit]
  let s = unit === 'month' ? startOfMonth(start) : unit === 'year' ? `${start.slice(0, 4)}-01-01` : start
  const buckets = []
  while (s <= end && buckets.length < 400) {
    const next = step(s)
    const last = addDays(next, -1)
    buckets.push({ start: s < start ? start : s, end: last > end ? end : last })
    s = next
  }
  return { unit, buckets }
}

/** Completions between two dates (inclusive). */
export function countBetween(byDay, start, end) {
  let n = 0
  for (const [d, c] of byDay) if (d >= start && d <= end) n += c
  return n
}

/** Most completions on a single day in the range: { date, count } or null. */
export function bestDay(byDay, start, end) {
  let best = null
  for (const [d, c] of byDay) if (d >= start && d <= end && c > 0 && (!best || c > best.count || (c === best.count && d > best.date))) best = { date: d, count: c }
  return best
}

/** Longest run of consecutive days with a completion inside the range. */
export function longestStreak(byDay, start, end) {
  const days = [...byDay.keys()].filter((d) => d >= start && d <= end && byDay.get(d) > 0).sort()
  let best = 0
  let run = 0
  let prev = null
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}
