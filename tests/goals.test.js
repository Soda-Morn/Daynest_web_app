import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useGoalStore } from '@/stores/goals'
import { useTaskStore } from '@/stores/tasks'
import { enableOutbox, persistence } from '@/services/persistence'
import { getAll } from '@/services/db'
import { goalToRow, milestoneToRow, rowToGoal, rowToMilestone, rowToTask, taskToRow } from '@/services/mappers'
import { computeProgress, goalMatches, isGoalOverdue, normalizeGoal } from '@/utils/goals'
import { emptyFilter, makePredicate } from '@/utils/filters'
import { mergeTask } from '@/utils/merge'
import { parseBackup } from '@/services/backup'
import { normalizeTask } from '@/utils/validation'
import { makeTask } from './helpers'

const names = { calendar: () => '', list: () => '', goal: () => '' }

/** A goal with two milestones, ready for tasks. */
function setup() {
  setActivePinia(createPinia())
  const goals = useGoalStore()
  const tasks = useTaskStore()
  const goal = goals.createGoal({ title: 'Learn Odoo 19', targetDate: '2026-12-31' })
  const m1 = goals.createMilestone(goal.id, { title: 'Understand the architecture' })
  const m2 = goals.createMilestone(goal.id, { title: 'Models and fields' })
  const add = (title, milestoneId, extra = {}) => tasks.createTask({ title, goalId: goal.id, milestoneId, ...extra }, 'cal').task
  return { goals, tasks, goal, m1, m2, add }
}

describe('goal validation', () => {
  it('needs a title and a sensible date range', () => {
    expect(() => normalizeGoal({ title: '  ' })).toThrow()
    expect(() => normalizeGoal({ title: 'X', startDate: '2026-12-10', targetDate: '2026-12-01' })).toThrow()
    const g = normalizeGoal({ title: ' Run a 10k ', icon: 'nope', priority: 'zzz', color: 'red' })
    expect(g).toMatchObject({ title: 'Run a 10k', icon: 'target', priority: 'medium', color: null, status: 'active' })
  })

  it('keeps a milestone link only together with its goal', () => {
    expect(normalizeTask({ title: 'a', milestoneId: 'm1' }).milestoneId).toBeNull()
    const t = normalizeTask({ title: 'a', goalId: 'g', milestoneId: 'm1', estimateMinutes: '90', actualMinutes: -5 })
    expect(t).toMatchObject({ goalId: 'g', milestoneId: 'm1', estimateMinutes: 90, actualMinutes: null })
  })
})

describe('goal progress', () => {
  it('counts tasks per goal and milestone, ignoring cancelled ones', () => {
    const { goals, tasks, goal, m1, m2, add } = setup()
    const a = add('Folder structure', m1.id)
    add('Modules', m1.id)
    add('Fields', m2.id)
    add('Loose task', null)
    add('Dropped', m2.id, { status: 'cancelled' })
    expect(goals.goalProgress(goal.id)).toMatchObject({ total: 4, done: 0, percent: 0 })

    // Completing from anywhere (e.g. the Today page) updates progress at once.
    tasks.setCompleted(tasks.resolveInstance(a.id), true)
    expect(goals.goalProgress(goal.id)).toMatchObject({ total: 4, done: 1, remaining: 3, percent: 25 })
    expect(goals.milestoneProgress(m1.id)).toMatchObject({ total: 2, done: 1, percent: 50, complete: false })
    expect(goals.milestoneProgress(m2.id)).toMatchObject({ total: 1, done: 0, percent: 0 })
  })

  it('uses clear rules for empty milestones and goals', () => {
    const { goals, goal, m1, m2 } = setup()
    expect(goals.goalProgress(goal.id).percent).toBe(0)
    goals.toggleMilestone(m1.id)
    expect(goals.milestoneProgress(m1.id)).toMatchObject({ percent: 100, complete: true })
    // No tasks: the goal follows its milestones marked complete…
    expect(goals.goalProgress(goal.id).percent).toBe(50)
    goals.toggleMilestone(m2.id)
    expect(goals.goalProgress(goal.id).percent).toBe(100)
    // …and a completed goal with nothing in it is 100%.
    const empty = goals.createGoal({ title: 'Empty' })
    goals.setStatus(empty.id, 'completed')
    expect(goals.goalProgress(empty.id).percent).toBe(100)
  })

  it('stays correct when tasks move, are deleted and restored', () => {
    const { goals, tasks, goal, m1, m2, add } = setup()
    const a = add('A', m1.id, { status: 'completed' })
    add('B', m1.id)
    // Move A to milestone 2.
    goals.assignTasks([a.id], goal.id, m2.id)
    expect(goals.milestoneProgress(m1.id)).toMatchObject({ total: 1, done: 0 })
    expect(goals.milestoneProgress(m2.id)).toMatchObject({ total: 1, done: 1, complete: true })
    // Delete and undo.
    const snap = tasks.deleteTasks([a.id])
    expect(goals.goalProgress(goal.id)).toMatchObject({ total: 1, done: 0 })
    tasks.restore(snap)
    expect(goals.goalProgress(goal.id)).toMatchObject({ total: 2, done: 1, percent: 50 })
  })

  it('ignores a milestone link that points into another goal', () => {
    const t = { goalId: 'g1', milestoneId: 'mX', status: 'completed' }
    const p = computeProgress([t], [{ id: 'g1' }, { id: 'g2' }], [{ id: 'mX', goalId: 'g2' }])
    expect(p.goals.get('g1')).toMatchObject({ total: 1, done: 1 })
    expect(p.milestones.get('mX')).toMatchObject({ total: 0 })
  })
})

describe('goal lifecycle', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('deleting a milestone keeps its tasks in the goal', () => {
    const { goals, tasks, goal, m1, add } = setup()
    const a = add('A', m1.id)
    const undo = goals.deleteMilestone(m1.id)
    expect(tasks.get(a.id)).toMatchObject({ goalId: goal.id, milestoneId: null })
    expect(goals.milestonesOf(goal.id)).toHaveLength(1)
    goals.restoreMilestone(undo)
    expect(tasks.get(a.id).milestoneId).toBe(m1.id)
    expect(goals.milestonesOf(goal.id)).toHaveLength(2)
  })

  it('deleting a goal keeps tasks by default, and undo restores everything', () => {
    const { goals, tasks, goal, m1, add } = setup()
    const a = add('A', m1.id)
    const undo = goals.deleteGoal(goal.id)
    expect(goals.goalById.has(goal.id)).toBe(false)
    expect(tasks.get(a.id)).toMatchObject({ goalId: null, milestoneId: null })
    goals.restoreGoal(undo)
    expect(goals.goalById.has(goal.id)).toBe(true)
    expect(tasks.get(a.id)).toMatchObject({ goalId: goal.id, milestoneId: m1.id })
  })

  it('can delete a goal together with its tasks', () => {
    const { goals, tasks, goal, add } = setup()
    const a = add('A', null)
    goals.deleteGoal(goal.id, { deleteTasks: true })
    expect(tasks.get(a.id)).toBeUndefined()
  })

  it('archives, restores, filters and spots overdue goals', () => {
    const { goals, goal } = setup()
    goals.setStatus(goal.id, 'archived')
    expect(goalMatches(goals.goalById.get(goal.id), 'all')).toBe(false)
    expect(goalMatches(goals.goalById.get(goal.id), 'archived')).toBe(true)
    goals.setStatus(goal.id, 'active')
    const g = goals.goalById.get(goal.id)
    expect(isGoalOverdue(g, goals.goalProgress(g.id), '2027-01-01')).toBe(true)
    expect(isGoalOverdue(g, goals.goalProgress(g.id), '2026-12-01')).toBe(false)
  })

  it('reorders milestones', () => {
    const { goals, goal, m1, m2 } = setup()
    goals.moveMilestone(m2.id, -1)
    expect(goals.milestonesOf(goal.id).map((m) => m.id)).toEqual([m2.id, m1.id])
  })

  it('duplicating a goal task keeps it in the goal', () => {
    const { tasks, goal, m1, add } = setup()
    const a = add('A', m1.id, { estimateMinutes: 45 })
    const { task } = tasks.duplicateInstance(tasks.resolveInstance(a.id))
    expect(task).toMatchObject({ goalId: goal.id, milestoneId: m1.id, estimateMinutes: 45 })
  })
})

describe('goal tasks everywhere', () => {
  it('filters calendar items by goal with a predicate', () => {
    const { tasks, goal, add } = setup()
    add('In goal', null, { startDate: '2026-11-26' })
    tasks.createTask({ title: 'Other', startDate: '2026-11-26' }, 'cal')
    const all = tasks.instancesInRange('2026-11-26', '2026-11-26')
    const onlyGoal = tasks.instancesInRange('2026-11-26', '2026-11-26', (t) => t.goalId === goal.id)
    expect(all.length - onlyGoal.length).toBeGreaterThanOrEqual(1)
    expect(onlyGoal.map((i) => i.title)).toEqual(['In goal'])
  })

  it('filters and searches tasks by goal', () => {
    const { goal, add } = setup()
    const t = add('Create XML views', null)
    const inst = { ...t, task: t, key: t.id }
    const other = makeTask({ title: 'Buy milk' })
    const otherInst = { ...other, task: other, key: other.id }
    const byGoal = makePredicate({ ...emptyFilter(), goalIds: [goal.id] }, '2026-11-26', names)
    expect(byGoal(inst)).toBe(true)
    expect(byGoal(otherInst)).toBe(false)
    const search = makePredicate({ ...emptyFilter(), query: 'odoo' }, '2026-11-26', { ...names, goal: (id) => (id === goal.id ? goal.title : '') })
    expect(search(inst)).toBe(true)
    expect(search(otherInst)).toBe(false)
  })

  it('merges a goal move made in one window with an edit made in another', () => {
    const base = makeTask({ id: 'x', updatedAt: '2026-11-26T08:00:00.000Z' })
    const mine = { ...base, goalId: 'g', milestoneId: 'm', updatedAt: '2026-11-26T09:00:00.000Z' }
    const theirs = { ...base, title: 'Renamed', updatedAt: '2026-11-26T08:30:00.000Z' }
    const { task, conflicts } = mergeTask(base, mine, theirs)
    expect(task).toMatchObject({ title: 'Renamed', goalId: 'g', milestoneId: 'm' })
    expect(conflicts).toEqual([])
  })
})

describe('goal backups', () => {
  it('restores goals and milestones, and drops links to anything missing', () => {
    const goal = normalizeGoal({ id: 'g1', title: 'Learn Odoo 19' })
    const backup = {
      app: 'daynest',
      calendars: [{ id: 'cal', name: 'Personal', color: '#8b72a8' }],
      lists: [],
      goals: [goal, { id: 'bad', title: '' }],
      milestones: [{ id: 'm1', goalId: 'g1', title: 'Basics' }, { id: 'm2', goalId: 'gone', title: 'Orphan' }],
      tasks: [
        makeTask({ id: 'a', goalId: 'g1', milestoneId: 'm1' }),
        makeTask({ id: 'b', goalId: 'gone', milestoneId: 'm2' }),
        makeTask({ id: 'c', goalId: 'g1', milestoneId: 'm2' }),
      ],
    }
    const parsed = parseBackup(JSON.stringify(backup))
    expect(parsed.goals.map((g) => g.id)).toEqual(['g1'])
    expect(parsed.milestones.map((m) => m.id)).toEqual(['m1'])
    const byId = Object.fromEntries(parsed.tasks.map((t) => [t.id, t]))
    expect(byId.a).toMatchObject({ goalId: 'g1', milestoneId: 'm1' })
    expect(byId.b).toMatchObject({ goalId: null, milestoneId: null })
    expect(byId.c).toMatchObject({ goalId: 'g1', milestoneId: null })
  })
})

describe('goal storage and sync mapping', () => {
  it('round-trips goals, milestones and task links through database rows', () => {
    const g = normalizeGoal({ id: 'g1', title: 'Goal', startDate: '2026-11-01', targetDate: '2026-12-01', color: '#8b72a8', icon: 'book' })
    expect(rowToGoal({ ...goalToRow(g), updated_at: g.updatedAt })).toMatchObject({ id: 'g1', title: 'Goal', icon: 'book', targetDate: '2026-12-01' })
    const m = { id: 'm1', goalId: 'g1', title: 'M', description: '', dueDate: null, order: 2, completedAt: null, createdAt: 'c' }
    expect(rowToMilestone({ ...milestoneToRow(m), updated_at: 'u' })).toMatchObject({ id: 'm1', goalId: 'g1', order: 2 })
    const t = makeTask({ goalId: 'g1', milestoneId: 'm1', estimateMinutes: 30, actualMinutes: 40 })
    expect(rowToTask(taskToRow(t))).toMatchObject({ goalId: 'g1', milestoneId: 'm1', estimateMinutes: 30, actualMinutes: 40 })
    // A milestone is never sent without its goal.
    expect(taskToRow({ ...t, goalId: null }).milestone_id).toBeNull()
  })

  it('saves goals and milestones locally and queues them for sync', async () => {
    const before = new Set((await getAll('outbox')).map((e) => e.seq))
    enableOutbox(true)
    let goalId
    try {
      const { goal, add, m1 } = setup()
      goalId = goal.id
      add('Linked task', m1.id)
      await persistence.flush()
    } finally {
      enableOutbox(false)
    }
    const saved = await persistence.loadGoals()
    expect(saved.goals.map((g) => g.id)).toContain(goalId)
    expect(saved.milestones.filter((m) => m.goalId === goalId)).toHaveLength(2)
    const tasks = (await persistence.loadAll()).tasks.filter((t) => t.goalId === goalId)
    expect(tasks).toHaveLength(1)
    const stores = (await getAll('outbox')).filter((e) => !before.has(e.seq)).map((e) => e.store)
    expect(new Set(stores)).toEqual(new Set(['goals', 'milestones', 'tasks']))
  })
})
