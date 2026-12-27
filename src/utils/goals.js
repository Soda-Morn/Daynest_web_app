import { isValidKey } from './date'
import { compareByDate, compareByOrder, isDone } from './task'
import { ValidationError } from './validation'
import { t } from '@/i18n'

/**
 * Goal planner rules, kept pure so they are easy to test and reuse.
 *
 *   Goal ─< Milestone ─< Task        (tasks may also sit in a goal without a milestone)
 *
 * PROGRESS (always derived from tasks, never stored):
 *  - A task counts toward a goal when `task.goalId` is the goal, and toward a
 *    milestone when `task.milestoneId` is the milestone *of that same goal*.
 *  - Cancelled tasks don't count at all; completed tasks count as done.
 *    A recurring task counts once (by the status of the series).
 *  - Milestone %: done / total. With no tasks: 100 if marked complete, else 0.
 *  - Goal %: done / total over all its tasks. With no tasks: 100 if the goal
 *    is completed, otherwise the share of milestones marked complete, else 0.
 * Because it is recomputed from the tasks, progress stays correct when tasks
 * are moved, deleted, restored or completed anywhere in the app.
 */

/** `label` is a getter so it always follows the current language. */
export const GOAL_STATUSES = ['active', 'paused', 'completed', 'archived'].map((value) => ({
  value,
  get label() {
    return t(`goals.status.${value}`)
  },
}))

/** "Active", "Paused"… in the current language. */
export const goalStatusLabel = (status) => (GOAL_STATUSES.some((s) => s.value === status) ? t(`goals.status.${status}`) : '')

/** Icon keys (rendered by GoalIcon.vue). */
export const GOAL_ICONS = ['target', 'book', 'code', 'dumbbell', 'heart', 'briefcase', 'graduation', 'piggy', 'plane', 'palette', 'music', 'sprout']

/** Category suggestions (keys); once picked, the text is stored as the user's own words. */
export const GOAL_CATEGORIES = ['learning', 'career', 'health', 'personal', 'finance', 'creative', 'travel']
/** The suggestions in the current language. */
export const goalCategorySuggestions = () => GOAL_CATEGORIES.map((c) => t(`goals.categories.${c}`))

const STATUS_VALUES = new Set(GOAL_STATUSES.map((s) => s.value))
const PRIORITY_VALUES = new Set(['low', 'medium', 'high', 'urgent'])
const HEX = /^#[0-9a-fA-F]{6}$/

const text = (v, max) => String(v ?? '').slice(0, max)
const date = (v) => (isValidKey(v) ? v : null)

/** Validates a goal; `prev` supplies the fields a patch leaves out. Throws ValidationError. */
export function normalizeGoal(input, prev = {}) {
  const v = { ...prev, ...input }
  const title = String(v.title ?? '').trim().slice(0, 120)
  if (!title) throw new ValidationError(t('goals.validation.goalTitle'))
  const startDate = date(v.startDate)
  const targetDate = date(v.targetDate)
  if (startDate && targetDate && targetDate < startDate) throw new ValidationError(t('goals.validation.targetBeforeStart'))
  const status = STATUS_VALUES.has(v.status) ? v.status : 'active'
  return {
    id: v.id,
    title,
    description: text(v.description, 2000),
    category: String(v.category ?? '').trim().slice(0, 40),
    startDate,
    targetDate,
    priority: PRIORITY_VALUES.has(v.priority) ? v.priority : 'medium',
    color: HEX.test(v.color ?? '') ? v.color : null,
    icon: GOAL_ICONS.includes(v.icon) ? v.icon : 'target',
    notes: text(v.notes, 20000),
    status,
    order: Number.isFinite(v.order) ? Math.round(v.order) : 0,
    completedAt: status === 'completed' ? (v.completedAt ?? new Date().toISOString()) : null,
    createdAt: v.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
}

/** Validates a milestone. Throws ValidationError. */
export function normalizeMilestone(input, prev = {}) {
  const v = { ...prev, ...input }
  const title = String(v.title ?? '').trim().slice(0, 120)
  if (!title) throw new ValidationError(t('goals.validation.milestoneTitle'))
  if (!v.goalId) throw new ValidationError(t('goals.validation.milestoneNeedsGoal'))
  return {
    id: v.id,
    goalId: String(v.goalId),
    title,
    description: text(v.description, 2000),
    dueDate: date(v.dueDate),
    order: Number.isFinite(v.order) ? Math.round(v.order) : 0,
    completedAt: v.completedAt ?? null,
    createdAt: v.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
}

const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0)

/**
 * Progress for every goal and milestone in one pass over the tasks.
 * Returns { goals: Map<goalId, P>, milestones: Map<milestoneId, P> } where
 * P = { total, done, remaining, percent, complete }.
 */
export function computeProgress(tasks, goals, milestones) {
  const msById = new Map(milestones.map((m) => [m.id, m]))
  const g = new Map(goals.map((x) => [x.id, { total: 0, done: 0 }]))
  const m = new Map(milestones.map((x) => [x.id, { total: 0, done: 0 }]))
  for (const t of tasks) {
    if (!t.goalId || t.status === 'cancelled') continue
    const gc = g.get(t.goalId)
    if (!gc) continue
    const done = t.status === 'completed' ? 1 : 0
    gc.total++
    gc.done += done
    const ms = t.milestoneId ? msById.get(t.milestoneId) : null
    if (ms && ms.goalId === t.goalId) {
      const mc = m.get(ms.id)
      mc.total++
      mc.done += done
    }
  }

  const milestoneOut = new Map()
  const msDoneByGoal = new Map()
  for (const ms of milestones) {
    const c = m.get(ms.id)
    const complete = c.total ? c.done === c.total : !!ms.completedAt
    const percent = c.total ? pct(c.done, c.total) : complete ? 100 : 0
    milestoneOut.set(ms.id, { total: c.total, done: c.done, remaining: c.total - c.done, percent, complete })
    const agg = msDoneByGoal.get(ms.goalId) ?? { n: 0, done: 0 }
    agg.n++
    if (complete) agg.done++
    msDoneByGoal.set(ms.goalId, agg)
  }

  const goalOut = new Map()
  for (const goal of goals) {
    const c = g.get(goal.id)
    let percent
    if (c.total) percent = pct(c.done, c.total)
    else if (goal.status === 'completed') percent = 100
    else {
      const agg = msDoneByGoal.get(goal.id)
      percent = agg ? pct(agg.done, agg.n) : 0
    }
    goalOut.set(goal.id, { total: c.total, done: c.done, remaining: c.total - c.done, percent, complete: percent === 100 })
  }
  return { goals: goalOut, milestones: milestoneOut }
}

/** An unfinished goal whose target date has passed. */
export function isGoalOverdue(goal, progress, today) {
  return (goal.status === 'active' || goal.status === 'paused') && !!goal.targetDate && goal.targetDate < today && (progress?.percent ?? 0) < 100
}

/**
 * Matches a goal against a dashboard filter: "progress" is active + paused,
 * "reached" is completed, "all" is everything but archived.
 */
export function goalMatches(goal, filter) {
  if (filter === 'progress') return goal.status === 'active' || goal.status === 'paused'
  if (filter === 'reached') return goal.status === 'completed'
  return filter === 'all' ? goal.status !== 'archived' : goal.status === filter
}

/** The task to do next: the earliest dated open task, else the first open one by order. */
export function pickNextTask(items) {
  const open = items.filter((i) => !isDone(i.status))
  const dated = open.filter((i) => i.startDate).sort(compareByDate)
  return dated[0] ?? open.sort(compareByOrder)[0] ?? null
}

/** Milestones of a goal in display order. */
export function sortMilestones(list) {
  return [...list].sort((a, b) => a.order - b.order || (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
}

/** "1h 30m", "45m" (Khmer: "1 ម៉ោង 30 នាទី"). */
export function formatMinutes(n) {
  if (!n) return ''
  const h = Math.floor(n / 60)
  const m = n % 60
  return h ? (m ? t('goals.duration.hoursMinutes', { h, m }) : t('goals.duration.hours', { h })) : t('goals.duration.minutes', { m })
}
