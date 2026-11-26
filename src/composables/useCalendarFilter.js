import { computed } from 'vue'
import { useCollectionsStore } from '@/stores/collections'
import { useGoalStore } from '@/stores/goals'
import { useUiStore } from '@/stores/ui'

/**
 * Which tasks the calendar shows: visible calendars, optionally narrowed to
 * one goal. Every calendar view uses this one predicate, so they always agree.
 */
export function useCalendarFilter() {
  const collections = useCollectionsStore()
  const goals = useGoalStore()
  const ui = useUiStore()

  /** The goal being filtered on, if it still exists. */
  const goalId = computed(() => (ui.calendarGoalId && goals.goalById.has(ui.calendarGoalId) ? ui.calendarGoalId : null))

  const filter = computed(() => {
    const visible = collections.visibleCalendarIds
    const g = goalId.value
    if (!g) return visible
    return (t) => visible.has(t.calendarId) && t.goalId === g
  })

  return { filter, goalId }
}
