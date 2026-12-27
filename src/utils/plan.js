import { addDays, addMonths, weekday } from './date'

/**
 * Plans: "learn X on these days for this long". Pure scheduling rules, kept
 * here so they are easy to test; QuickAdd's Plan mode turns the result into
 * a goal and ordinary tasks.
 *
 *  - Each topic gets its own study day, in order (one dated task per topic).
 *  - Topics that don't fit keep going on the next study days after the end.
 *  - With no topics, the plan is one weekly task on the chosen days.
 *  - Optionally, study days left after the last topic become one weekly
 *    "practice" task until the end.
 */

/** Duration presets. The end date is inclusive. */
export const PLAN_DURATIONS = [
  { key: 'w1', days: 7 },
  { key: 'w2', days: 14 },
  { key: 'm1', months: 1 },
  { key: 'm3', months: 3 },
]

/** Last day (inclusive) of a plan starting on `start`. */
export function planEnd(start, durationKey) {
  const d = PLAN_DURATIONS.find((x) => x.key === durationKey) ?? PLAN_DURATIONS[2]
  return d.months ? addDays(addMonths(start, d.months), -1) : addDays(start, d.days - 1)
}

/**
 * Study days from `start` on the given weekdays (0 = Sunday): every one up to
 * `end`, and further if `atLeast` days are needed.
 */
export function studyDays(start, end, weekdays, atLeast = 0) {
  const set = new Set(weekdays)
  const out = []
  if (!set.size) return out
  // Bounded walk: a year past the end is far more than any plan needs.
  for (let d = start, i = 0; i < 800; d = addDays(d, 1), i++) {
    if (d > end && out.length >= atLeast) break
    if (set.has(weekday(d))) out.push(d)
  }
  return out
}

/**
 * @param {{ topics: string[], start: string, end: string, weekdays: number[], practice: boolean }} p
 * @returns {{
 *   topicTasks: { title: string, date: string }[],
 *   repeat: { startDate: string, until: string, count: number } | null,
 *   end: string,
 *   overflow: boolean,
 *   sessions: number,
 * }}
 * `repeat` is the weekly task (the whole plan when there are no topics, or the
 * practice days after the last topic); `end` may move past the chosen end
 * when the topics need more days (`overflow`).
 */
export function buildPlan({ topics, start, end, weekdays, practice }) {
  const days = studyDays(start, end, weekdays, topics.length)
  if (!days.length) return { topicTasks: [], repeat: null, end, overflow: false, sessions: 0 }
  if (!topics.length) {
    const inRange = days.filter((d) => d <= end)
    return { topicTasks: [], repeat: { startDate: inRange[0], until: end, count: inRange.length }, end, overflow: false, sessions: inRange.length }
  }
  const topicTasks = topics.map((title, i) => ({ title, date: days[i] }))
  const last = topicTasks[topicTasks.length - 1].date
  const overflow = last > end
  const rest = practice && !overflow ? days.filter((d) => d > last && d <= end) : []
  const repeat = rest.length ? { startDate: rest[0], until: end, count: rest.length } : null
  return { topicTasks, repeat, end: overflow ? last : end, overflow, sessions: topicTasks.length + rest.length }
}
