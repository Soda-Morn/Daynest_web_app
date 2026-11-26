import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHabitStore } from '@/stores/habits'
import { enableOutbox, persistence } from '@/services/persistence'
import { getAll } from '@/services/db'
import { habitLogToRow, rowToHabitLog } from '@/services/mappers'
import { calendarDays, clampTarget, frequencyLabel, habitEndTime, periodOf, progressOn, streakOf } from '@/utils/habits'
import { addDays, todayKey } from '@/utils/date'

const daily = { frequency: 'daily', target: 1 }
const weekly3 = { frequency: 'weekly', target: 3 }

describe('habit maths', () => {
  it('finds the period around a date', () => {
    // 2026-11-26 is a Thursday.
    expect(periodOf('2026-11-26', 'daily')).toEqual({ start: '2026-11-26', end: '2026-11-26' })
    expect(periodOf('2026-11-26', 'weekly', 0)).toEqual({ start: '2026-11-22', end: '2026-11-28' })
    expect(periodOf('2026-11-26', 'weekly', 1)).toEqual({ start: '2026-11-23', end: '2026-11-29' })
    expect(periodOf('2026-02-10', 'monthly')).toEqual({ start: '2026-02-01', end: '2026-02-28' })
  })

  it('keeps targets within what a period allows', () => {
    expect(clampTarget('daily', 5)).toBe(1)
    expect(clampTarget('weekly', 9)).toBe(7)
    expect(clampTarget('monthly', 0)).toBe(1)
    expect(clampTarget('monthly', 'x')).toBe(1)
  })

  it('counts progress in the current period', () => {
    const done = new Set(['2026-11-23', '2026-11-25', '2026-11-20'])
    expect(progressOn(weekly3, done, '2026-11-26', 1)).toMatchObject({ count: 2, target: 3, met: false })
  })

  it('counts a daily streak without breaking on an unchecked today', () => {
    const today = '2026-11-26'
    const done = new Set([addDays(today, -1), addDays(today, -2), addDays(today, -3), addDays(today, -5)])
    expect(streakOf(daily, done, today)).toBe(3)
    done.add(today)
    expect(streakOf(daily, done, today)).toBe(4)
    expect(streakOf(daily, new Set(), today)).toBe(0)
  })

  it('counts a weekly streak by weeks that met the goal', () => {
    // Weeks start Monday. This week (from 11-23) has 1 so far; the two before met 3.
    const done = new Set(['2026-11-23', '2026-11-16', '2026-11-18', '2026-11-20', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-03'])
    expect(streakOf(weekly3, done, '2026-11-26', 1)).toBe(2)
  })

  it('describes the frequency', () => {
    expect(frequencyLabel(daily)).toBe('Every day')
    expect(frequencyLabel({ frequency: 'weekly', target: 1 })).toBe('Once a week')
    expect(frequencyLabel(weekly3)).toBe('3 times a week')
    expect(frequencyLabel({ frequency: 'monthly', target: 2 })).toBe('Twice a month')
  })
})

describe('habits on the calendar', () => {
  const created = '2026-11-23T08:00:00.000Z'

  it('shows a daily habit every day from the day it was created', () => {
    const h = { ...daily, createdAt: created }
    const days = calendarDays(h, new Set(['2026-11-20']), '2026-11-19', '2026-11-25')
    // Checked before creation still shows; unchecked days before it don't.
    expect(days).toEqual(['2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25'])
  })

  it('shows a weekly habit until the week’s goal is met, then only checked days', () => {
    const h = { frequency: 'weekly', target: 2, createdAt: '2026-11-01T08:00:00.000Z' }
    // Week Mon 11-23 … Sun 11-29 is met (2 checks); the next week is not.
    const done = new Set(['2026-11-23', '2026-11-25'])
    const days = calendarDays(h, done, '2026-11-23', '2026-12-01', 1)
    expect(days).toEqual(['2026-11-23', '2026-11-25', '2026-11-30', '2026-12-01'])
  })

  it('ends a block 30 minutes later, never past midnight', () => {
    expect(habitEndTime('07:00')).toBe('07:30')
    expect(habitEndTime('23:45')).toBe('23:59')
  })

  it('builds calendar items only for habits with a time', () => {
    setActivePinia(createPinia())
    const s = useHabitStore()
    const timed = s.createHabit({ name: 'Walk', time: '07:00' })
    s.createHabit({ name: 'No time' })
    s.createHabit({ name: 'Bad time', time: '25:00' })
    const today = todayKey()
    s.toggle(timed.id, today)
    const items = s.calendarInstances(today, today)
    expect(items.map((i) => i.title)).toEqual(['Walk'])
    expect(items[0]).toMatchObject({ startTime: '07:00', endTime: '07:30', status: 'completed', habit: s.habitById.get(timed.id) })
    expect(s.habits.find((h) => h.name === 'Bad time').time).toBeNull()
  })
})

describe('habit store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('creates, validates and toggles habits', () => {
    const s = useHabitStore()
    const h = s.createHabit({ name: '  Read  ', frequency: 'daily', target: 4 })
    expect(h).toMatchObject({ name: 'Read', frequency: 'daily', target: 1 })
    expect(() => s.createHabit({ name: '   ' })).toThrow()

    expect(s.toggle(h.id, '2026-11-26')).toBe(true)
    expect(s.isDone(h.id, '2026-11-26')).toBe(true)
    expect(s.toggle(h.id, '2026-11-26')).toBe(false)
    expect(s.isDone(h.id, '2026-11-26')).toBe(false)
    expect(s.toggle('missing', '2026-11-26')).toBe(false)
  })

  it('clamps the target when the frequency changes', () => {
    const s = useHabitStore()
    const h = s.createHabit({ name: 'Run', frequency: 'monthly', target: 12 })
    s.updateHabit(h.id, { frequency: 'weekly' })
    expect(s.habitById.get(h.id)).toMatchObject({ frequency: 'weekly', target: 7 })
  })

  it('saves habits and check-ins, and deletes a habit with its history', async () => {
    const s = useHabitStore()
    const h = s.createHabit({ name: 'Stretch' })
    s.toggle(h.id, '2026-11-25')
    s.toggle(h.id, '2026-11-26')
    await persistence.flush()
    let saved = await persistence.loadHabits()
    expect(saved.habits.map((x) => x.id)).toContain(h.id)
    expect(saved.habitLogs.filter((l) => l.habitId === h.id && l.completed)).toHaveLength(2)

    // A fresh window loads the same data.
    setActivePinia(createPinia())
    const other = useHabitStore()
    other.hydrate(saved.habits, saved.habitLogs)
    expect(other.doneDates(h.id).size).toBe(2)

    other.deleteHabit(h.id)
    await persistence.flush()
    saved = await persistence.loadHabits()
    expect(saved.habits.find((x) => x.id === h.id)).toBeUndefined()
    expect(saved.habitLogs.filter((l) => l.habitId === h.id)).toHaveLength(0)
  })

  it('queues habit changes for cloud sync, habits before their logs', async () => {
    const before = new Set((await getAll('outbox')).map((e) => e.seq))
    enableOutbox(true)
    try {
      const s = useHabitStore()
      const h = s.createHabit({ name: 'Meditate' })
      s.toggle(h.id, '2026-11-26')
      await persistence.flush()
    } finally {
      enableOutbox(false)
    }
    const added = (await getAll('outbox')).filter((e) => !before.has(e.seq))
    expect(added.map((e) => e.store).sort()).toEqual(['habitLogs', 'habits'])
  })
})

describe('habit log mapping', () => {
  it('round-trips a check-in', () => {
    const row = { id: 'srv', habit_id: 'h1', completed_date: '2026-11-26', completed: true, updated_at: 'x' }
    const log = rowToHabitLog(row)
    expect(log).toEqual({ key: 'h1:2026-11-26', habitId: 'h1', date: '2026-11-26', completed: true })
    expect(habitLogToRow(log)).toEqual({ habit_id: 'h1', completed_date: '2026-11-26', completed: true })
  })
})
