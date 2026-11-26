import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { PALETTE } from '@/constants'
import { t } from '@/i18n'
import { persistence } from '@/services/persistence'
import { habitLogKey } from '@/services/mappers'
import { calendarDays, clampTarget, FREQUENCIES, habitEndTime } from '@/utils/habits'
import { isValidTime } from '@/utils/date'
import { uid, ValidationError } from '@/utils/validation'

const FREQ_VALUES = new Set(FREQUENCIES.map((f) => f.value))
const HEX = /^#[0-9a-fA-F]{6}$/

/** Validates user input for a habit (limits match the database). */
function normalizeHabit(input, prev) {
  const name = String(input.name ?? prev?.name ?? '').trim()
  if (!name) throw new ValidationError(t('habits.validation.nameRequired'))
  if (name.length > 80) throw new ValidationError(t('habits.validation.nameTooLong'))
  const frequency = FREQ_VALUES.has(input.frequency) ? input.frequency : (prev?.frequency ?? 'daily')
  const color = input.color !== undefined ? input.color : prev?.color
  const time = input.time !== undefined ? input.time : prev?.time
  return {
    time: time && isValidTime(time) ? time : null,
    name,
    description: String(input.description ?? prev?.description ?? '').slice(0, 1000),
    frequency,
    target: clampTarget(frequency, input.target ?? prev?.target ?? 1),
    color: color && HEX.test(color) ? color : PALETTE[0].value,
  }
}

/** Habits and their daily check-ins (one log per habit per day). */
export const useHabitStore = defineStore('habits', () => {
  const habits = shallowRef([])
  /** "<habitId>:<date>" → { key, habitId, date, completed } */
  const logs = shallowRef(new Map())

  const sortedHabits = computed(() =>
    [...habits.value].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id)),
  )
  const habitById = computed(() => new Map(habits.value.map((h) => [h.id, h])))

  /** habitId → Set of checked dates. */
  const doneByHabit = computed(() => {
    const map = new Map(habits.value.map((h) => [h.id, new Set()]))
    for (const l of logs.value.values()) if (l.completed) map.get(l.habitId)?.add(l.date)
    return map
  })

  const EMPTY = new Set()
  const doneDates = (habitId) => doneByHabit.value.get(habitId) ?? EMPTY
  const isDone = (habitId, date) => doneDates(habitId).has(date)

  function hydrate(h = [], l = []) {
    habits.value = h
    logs.value = new Map(l.map((x) => [x.key, x]))
  }

  function createHabit(input) {
    const habit = { id: uid(), ...normalizeHabit(input), createdAt: new Date().toISOString() }
    habits.value = [...habits.value, habit]
    persistence.saveHabit(habit)
    return habit
  }

  function updateHabit(id, patch) {
    const prev = habitById.value.get(id)
    if (!prev) return
    const next = { ...prev, ...normalizeHabit(patch, prev) }
    habits.value = habits.value.map((h) => (h.id === id ? next : h))
    persistence.saveHabit(next)
  }

  /** Deletes a habit and its history. */
  function deleteHabit(id) {
    habits.value = habits.value.filter((h) => h.id !== id)
    const next = new Map(logs.value)
    for (const [key, l] of logs.value) {
      if (l.habitId !== id) continue
      next.delete(key)
      persistence.deleteHabitLog(key)
    }
    logs.value = next
    persistence.deleteHabit(id)
  }

  /** Checks or unchecks a day. Returns the new state. */
  function toggle(habitId, date) {
    if (!habitById.value.has(habitId)) return false
    const key = habitLogKey(habitId, date)
    const log = { key, habitId, date, completed: !logs.value.get(key)?.completed }
    const next = new Map(logs.value)
    next.set(key, log)
    logs.value = next
    persistence.saveHabitLog(log)
    return log.completed
  }

  /**
   * Calendar items for habits that have a time. They look like task
   * instances to the calendar layout, but carry `habit` instead of a real
   * task: views open/drag tasks and check off habits.
   */
  function calendarInstances(start, end, weekStartsOn = 0) {
    const out = []
    for (const h of habits.value) {
      if (!h.time) continue
      const done = doneDates(h.id)
      const endTime = habitEndTime(h.time)
      const task = { id: h.id, calendarId: '', recurrence: null }
      for (const d of calendarDays(h, done, start, end, weekStartsOn)) {
        out.push({
          key: `habit:${h.id}@${d}`,
          habit: h,
          task,
          occurrence: d,
          title: h.name,
          description: h.description,
          startDate: d,
          dueDate: d,
          startTime: h.time,
          endTime,
          priority: 'medium',
          status: done.has(d) ? 'completed' : 'todo',
          subtasks: [],
          completedAt: null,
        })
      }
    }
    return out
  }

  return { habits, logs, sortedHabits, habitById, doneByHabit, doneDates, isDone, hydrate, createHabit, updateHabit, deleteHabit, toggle, calendarInstances }
})
