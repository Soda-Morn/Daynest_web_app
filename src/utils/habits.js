import { t } from '@/i18n'
import { addDays, eachDay, endOfMonth, maxKey, minutesToTime, startOfMonth, startOfWeek, timeToMinutes, toKey } from './date'

/**
 * Habit maths on local date keys ("YYYY-MM-DD").
 *
 * A habit is checked at most once per day. Its `target` is how many checked
 * days a period needs: always 1 for daily habits, up to 7 a week or 31 a month.
 */

/** `label` is translated each time it is read (so it follows the language). */
export const FREQUENCIES = ['daily', 'weekly', 'monthly'].map((value) => ({
  value,
  get label() {
    return t(`habits.frequency.${value}`)
  },
}))

export const MAX_TARGET = { daily: 1, weekly: 7, monthly: 31 }

/** Keeps a target inside what its frequency allows. */
export function clampTarget(frequency, target) {
  const max = MAX_TARGET[frequency] ?? 1
  const n = Math.round(Number(target))
  return Number.isFinite(n) ? Math.min(max, Math.max(1, n)) : 1
}

/** First and last day of the period (day, week or month) that contains `date`. */
export function periodOf(date, frequency, weekStartsOn = 0) {
  if (frequency === 'weekly') {
    const start = startOfWeek(date, weekStartsOn)
    return { start, end: addDays(start, 6) }
  }
  if (frequency === 'monthly') return { start: startOfMonth(date), end: endOfMonth(date) }
  return { start: date, end: date }
}

/** Checked days within [start, end]. */
export function countBetween(done, start, end) {
  if (!done.size) return 0
  if (start === end) return done.has(start) ? 1 : 0
  let n = 0
  for (const d of eachDay(start, end)) if (done.has(d)) n++
  return n
}

/** Progress in the period that contains `date`. */
export function progressOn(habit, done, date, weekStartsOn = 0) {
  const { start, end } = periodOf(date, habit.frequency, weekStartsOn)
  const count = countBetween(done, start, end)
  return { count, target: habit.target, met: count >= habit.target, start, end }
}

/**
 * Consecutive periods that met the target, ending with the current one. The
 * current period only adds to the streak once met; while it is still in
 * progress it never breaks it.
 */
export function streakOf(habit, done, today, weekStartsOn = 0) {
  if (!done.size) return 0
  let earliest = today
  for (const d of done) if (d < earliest) earliest = d
  let { start, end } = periodOf(today, habit.frequency, weekStartsOn)
  let streak = 0
  if (countBetween(done, start, end) >= habit.target) streak++
  // Bounded walk back through earlier periods.
  for (let i = 0; i < 5000; i++) {
    ;({ start, end } = periodOf(addDays(start, -1), habit.frequency, weekStartsOn))
    if (end < earliest || countBetween(done, start, end) < habit.target) break
    streak++
  }
  return streak
}

/** "Every day", "3 times a week", "Once a month"… */
export function frequencyLabel(habit) {
  if (habit.frequency === 'daily') return t('habits.frequency.everyDay')
  const unit = habit.frequency === 'weekly' ? 'Week' : 'Month'
  if (habit.target === 1) return t(`habits.frequency.once${unit}`)
  if (habit.target === 2) return t(`habits.frequency.twice${unit}`)
  return t(`habits.frequency.times${unit}`, { count: habit.target })
}

/** How long a habit block is on the calendar. */
export const HABIT_MINUTES = 30

/** End of a habit's calendar block (never past midnight). */
export function habitEndTime(time) {
  return minutesToTime(Math.min(timeToMinutes(time) + HABIT_MINUTES, 23 * 60 + 59))
}

/**
 * Days in [start, end] when a habit shows on the calendar: every day it was
 * checked, plus — from the day it was created — every day it is still due.
 * Daily habits are due every day; weekly and monthly ones until that week's
 * or month's goal is met.
 */
export function calendarDays(habit, done, start, end, weekStartsOn = 0) {
  const from = habit.createdAt ? maxKey(start, toKey(new Date(habit.createdAt))) : start
  const metByPeriod = new Map()
  const out = []
  for (const d of eachDay(start, end)) {
    if (done.has(d)) out.push(d)
    else if (d < from) continue
    else if (habit.frequency === 'daily') out.push(d)
    else {
      const p = periodOf(d, habit.frequency, weekStartsOn)
      let met = metByPeriod.get(p.start)
      if (met === undefined) metByPeriod.set(p.start, (met = countBetween(done, p.start, p.end) >= habit.target))
      if (!met) out.push(d)
    }
  }
  return out
}

/** "day" | "week" | "month": the period a habit's frequency counts in. */
export function periodUnit(frequency) {
  return frequency === 'weekly' ? 'week' : frequency === 'monthly' ? 'month' : 'day'
}

/** "day" / "weeks"… (translated), for streak labels. */
export function periodNoun(frequency, n = 1) {
  return t(`habits.period.${periodUnit(frequency)}`, { count: n })
}
