import { useCollectionsStore } from '@/stores/collections'
import { useHabitStore } from '@/stores/habits'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { useToast } from './useToast'
import { useCalendarFilter } from './useCalendarFilter'
import { formatDate } from '@/utils/date'
import { t } from '@/i18n'

/**
 * Habits on the calendar: calendar views mix habit items (`inst.habit`) in
 * with task instances. Clicking a habit checks it off for that day.
 */
export function useHabitCalendar() {
  const habits = useHabitStore()
  const collections = useCollectionsStore()
  const settings = useSettingsStore()
  const ui = useUiStore()
  const toast = useToast()
  const { goalId } = useCalendarFilter()

  /** Task instances plus habit items for [start, end] (none while the calendar is narrowed to a goal). */
  const withHabits = (taskInstances, start, end) => {
    if (goalId.value) return taskInstances
    const extra = habits.calendarInstances(start, end, settings.settings.weekStartsOn)
    return extra.length ? [...taskInstances, ...extra] : taskInstances
  }

  const colorOf = (inst) => (inst.habit ? inst.habit.color : collections.colorOf(inst.task.calendarId))

  /** Checks or unchecks a habit's day (not in the future), with undo. */
  function toggle(inst) {
    const { habit, occurrence: date } = inst
    if (date > ui.today) {
      toast.show(t('calendar.habitToast.notYet', { name: habit.name, date: formatDate(date, { weekday: 'long', month: 'short', day: 'numeric' }) }))
      return
    }
    const done = habits.toggle(habit.id, date)
    const when = date === ui.today ? t('calendar.habitToast.today') : formatDate(date, { month: 'short', day: 'numeric' })
    toast.undoable(t(done ? 'calendar.habitToast.done' : 'calendar.habitToast.unchecked', { name: habit.name, when }), () => habits.toggle(habit.id, date))
  }

  return { withHabits, colorOf, toggle }
}
