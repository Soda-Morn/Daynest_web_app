import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { persistence } from '@/services/persistence'
import { computeProgress, normalizeGoal, normalizeMilestone, sortMilestones } from '@/utils/goals'
import { uid } from '@/utils/validation'
import { useTaskStore } from './tasks'

const EMPTY = Object.freeze([])
const NO_PROGRESS = Object.freeze({ total: 0, done: 0, remaining: 0, percent: 0, complete: false })

/**
 * Goals and their milestones. A goal's action items are ordinary tasks
 * (`task.goalId`, `task.milestoneId`) kept in the task store, so they show
 * up everywhere and are never duplicated. Progress is derived, not stored.
 */
export const useGoalStore = defineStore('goals', () => {
  const tasks = useTaskStore()
  const goals = shallowRef([])
  const milestones = shallowRef([])

  /* ---------------- Reads ---------------- */

  const sortedGoals = computed(() => [...goals.value].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')))
  const goalById = computed(() => new Map(goals.value.map((g) => [g.id, g])))
  const milestoneById = computed(() => new Map(milestones.value.map((m) => [m.id, m])))
  const milestonesByGoal = computed(() => {
    const map = new Map()
    for (const m of milestones.value) {
      const arr = map.get(m.goalId)
      if (arr) arr.push(m)
      else map.set(m.goalId, [m])
    }
    for (const [k, arr] of map) map.set(k, sortMilestones(arr))
    return map
  })

  /** Tasks of each goal, in one pass over all tasks. */
  const tasksByGoal = computed(() => {
    const map = new Map()
    for (const t of tasks.byId.values()) {
      if (!t.goalId || !goalById.value.has(t.goalId)) continue
      const arr = map.get(t.goalId)
      if (arr) arr.push(t)
      else map.set(t.goalId, [t])
    }
    return map
  })

  /** Progress for all goals and milestones; recomputed only when tasks, goals or milestones change. */
  const progress = computed(() => computeProgress(tasks.byId.values(), goals.value, milestones.value))

  const milestonesOf = (goalId) => milestonesByGoal.value.get(goalId) ?? EMPTY
  const tasksOf = (goalId) => tasksByGoal.value.get(goalId) ?? EMPTY
  const goalProgress = (id) => progress.value.goals.get(id) ?? NO_PROGRESS
  const milestoneProgress = (id) => progress.value.milestones.get(id) ?? NO_PROGRESS

  /** The milestone a task really sits in (ignores stale links to another goal's milestone). */
  function milestoneOfTask(t) {
    const m = t.milestoneId ? milestoneById.value.get(t.milestoneId) : null
    return m && m.goalId === t.goalId ? m : null
  }

  function hydrate(g = [], m = []) {
    goals.value = g
    milestones.value = m
  }

  /* ---------------- Goals ---------------- */

  function createGoal(input) {
    const goal = normalizeGoal({ ...input, id: uid(), order: goals.value.length })
    goals.value = [...goals.value, goal]
    persistence.saveGoal(goal)
    return goal
  }

  function updateGoal(id, patch) {
    const prev = goalById.value.get(id)
    if (!prev) return null
    const next = normalizeGoal({ ...patch, id }, prev)
    goals.value = goals.value.map((g) => (g.id === id ? next : g))
    persistence.saveGoal(next)
    return next
  }

  /** Active / paused / completed / archived. Archiving keeps everything and can be undone. */
  function setStatus(id, status) {
    return updateGoal(id, { status, completedAt: status === 'completed' ? new Date().toISOString() : null })
  }

  /**
   * Deletes a goal and its milestones. Its tasks are kept and simply leave
   * the goal, unless `deleteTasks` is set. Returns an undo snapshot.
   */
  function deleteGoal(id, { deleteTasks = false } = {}) {
    const goal = goalById.value.get(id)
    if (!goal) return null
    const ms = milestonesOf(id)
    const ids = tasksOf(id).map((t) => t.id)
    const taskSnap = deleteTasks ? tasks.deleteTasks(ids) : tasks.patchTasks(ids, { goalId: null, milestoneId: null })
    milestones.value = milestones.value.filter((m) => m.goalId !== id)
    ms.forEach((m) => persistence.deleteMilestone(m.id))
    goals.value = goals.value.filter((g) => g.id !== id)
    persistence.deleteGoal(id)
    return { goal, milestones: ms, taskSnap }
  }

  /** Undoes deleteGoal: the goal, its milestones and its tasks come back as they were. */
  function restoreGoal(snap) {
    if (!snap) return
    goals.value = [...goals.value.filter((g) => g.id !== snap.goal.id), snap.goal]
    persistence.saveGoal(snap.goal)
    const ids = new Set(snap.milestones.map((m) => m.id))
    milestones.value = [...milestones.value.filter((m) => !ids.has(m.id)), ...snap.milestones]
    snap.milestones.forEach((m) => persistence.saveMilestone(m))
    tasks.restore(snap.taskSnap)
  }

  /* ---------------- Milestones ---------------- */

  function createMilestone(goalId, input) {
    if (!goalById.value.has(goalId)) return null
    const last = milestonesOf(goalId).at(-1)
    const m = normalizeMilestone({ ...input, id: uid(), goalId, order: (last?.order ?? -1) + 1 })
    milestones.value = [...milestones.value, m]
    persistence.saveMilestone(m)
    return m
  }

  function updateMilestone(id, patch) {
    const prev = milestoneById.value.get(id)
    if (!prev) return null
    const next = normalizeMilestone({ ...patch, id, goalId: prev.goalId }, prev)
    milestones.value = milestones.value.map((m) => (m.id === id ? next : m))
    persistence.saveMilestone(next)
    return next
  }

  /** Marks a milestone complete (or not). With tasks, completion follows them; this flag covers empty milestones. */
  function toggleMilestone(id) {
    const m = milestoneById.value.get(id)
    if (!m) return
    updateMilestone(id, { completedAt: m.completedAt ? null : new Date().toISOString() })
  }

  /** Moves a milestone up (-1) or down (+1) within its goal. */
  function moveMilestone(id, delta) {
    const m = milestoneById.value.get(id)
    if (!m) return
    const list = [...milestonesOf(m.goalId)]
    const from = list.findIndex((x) => x.id === id)
    const to = from + delta
    if (to < 0 || to >= list.length) return
    list.splice(to, 0, ...list.splice(from, 1))
    reorderMilestones(m.goalId, list.map((x) => x.id))
  }

  /** Saves a new milestone order (ids in display order). */
  function reorderMilestones(goalId, ids) {
    const pos = new Map(ids.map((id, i) => [id, i]))
    const changed = []
    milestones.value = milestones.value.map((m) => {
      if (m.goalId !== goalId || !pos.has(m.id) || m.order === pos.get(m.id)) return m
      const next = { ...m, order: pos.get(m.id), updatedAt: new Date().toISOString() }
      changed.push(next)
      return next
    })
    changed.forEach((m) => persistence.saveMilestone(m))
  }

  /** Deletes a milestone; its tasks stay in the goal without a milestone. Returns an undo snapshot. */
  function deleteMilestone(id) {
    const m = milestoneById.value.get(id)
    if (!m) return null
    const ids = tasksOf(m.goalId).filter((t) => t.milestoneId === id).map((t) => t.id)
    const taskSnap = tasks.patchTasks(ids, { milestoneId: null })
    milestones.value = milestones.value.filter((x) => x.id !== id)
    persistence.deleteMilestone(id)
    return { milestone: m, taskSnap }
  }

  function restoreMilestone(snap) {
    if (!snap) return
    milestones.value = [...milestones.value.filter((m) => m.id !== snap.milestone.id), snap.milestone]
    persistence.saveMilestone(snap.milestone)
    tasks.restore(snap.taskSnap)
  }

  /* ---------------- Tasks ↔ goals ---------------- */

  /**
   * Moves tasks into a goal / milestone (null milestone = "no milestone",
   * null goal = leave the goal). Returns an undo snapshot.
   */
  function assignTasks(taskIds, goalId, milestoneId = null) {
    const ms = milestoneId ? milestoneById.value.get(milestoneId) : null
    const validMs = ms && ms.goalId === goalId ? milestoneId : null
    return tasks.patchTasks(taskIds, { goalId: goalId || null, milestoneId: goalId ? validMs : null })
  }

  return {
    goals,
    milestones,
    sortedGoals,
    goalById,
    milestoneById,
    milestonesByGoal,
    tasksByGoal,
    progress,
    milestonesOf,
    tasksOf,
    goalProgress,
    milestoneProgress,
    milestoneOfTask,
    hydrate,
    createGoal,
    updateGoal,
    setStatus,
    deleteGoal,
    restoreGoal,
    createMilestone,
    updateMilestone,
    toggleMilestone,
    moveMilestone,
    reorderMilestones,
    deleteMilestone,
    restoreMilestone,
    assignTasks,
  }
})
