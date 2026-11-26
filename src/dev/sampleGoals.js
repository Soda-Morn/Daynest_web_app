import { useCollectionsStore } from '@/stores/collections'
import { useGoalStore } from '@/stores/goals'
import { useTaskStore } from '@/stores/tasks'
import { addDays, todayKey } from '@/utils/date'
import { uid } from '@/utils/validation'

/**
 * DEVELOPMENT ONLY. Realistic sample goals, created through the stores so
 * they are saved and synced like anything the user makes. Dates are relative
 * to today: some work is done, some is due today, one task is overdue, and
 * the rest is planned ahead — so every screen has something to show.
 *
 *   __daynest.seedGoals()         adds the samples (skips ones already there)
 *   __daynest.clearSampleGoals()  removes them and their tasks
 */

const SAMPLES = [
  {
    goal: {
      title: 'Learn Odoo 19',
      description: 'Become confident building custom Odoo 19 modules, so I can take on development tasks at work.',
      category: 'Learning',
      icon: 'code',
      color: '#8b72a8',
      priority: 'high',
      start: -14,
      target: 60,
      notes: 'Resources:\n- Odoo 19 developer documentation\n- Odoo tutorials: “Server framework 101”\n- Practice database: odoo19-dev\n\nRule: one small step every weekday evening.',
    },
    calendar: 'Study',
    loose: [
      { title: 'Set up the Odoo 19 dev environment', date: -14, done: true, est: 90, actual: 120 },
      { title: 'Watch a talk on ORM performance', date: -3, est: 45 }, // overdue on purpose
    ],
    milestones: [
      {
        title: 'Understand Odoo architecture',
        description: 'Know where things live and how a module is loaded.',
        due: -2,
        tasks: [
          { title: 'Understand the Odoo folder structure', date: -13, done: true, est: 45, actual: 40 },
          { title: 'Learn how modules work', date: -11, done: true, est: 60, actual: 75 },
          { title: 'Understand __manifest__.py', date: -8, done: true, est: 30, actual: 30 },
          { title: 'Learn the ORM basics', date: -4, done: true, est: 90, actual: 120 },
        ],
      },
      {
        title: 'Learn models and fields',
        description: 'Create models confidently and pick the right field types.',
        due: 10,
        tasks: [
          { title: 'Create a custom model', date: -1, done: true, est: 60, actual: 50 },
          { title: 'Understand field types', date: 0, start: '19:00', end: '20:00', priority: 'high', est: 60 },
          { title: 'Learn model inheritance', date: 2, start: '20:00', end: '21:00', est: 60 },
          {
            title: 'Practice relationships',
            date: 5,
            start: '19:30',
            end: '21:00',
            est: 90,
            subtasks: ['Many2one', 'One2many', 'Many2many'],
          },
        ],
      },
      {
        title: 'Build a custom module',
        description: 'A small module with models, views, menus and actions.',
        due: 30,
        tasks: [
          { title: 'Create the module structure', date: 12, est: 45 },
          { title: 'Add Python models', date: 15, est: 90 },
          { title: 'Create XML views', date: 18, est: 120, subtasks: ['Form view', 'List view', 'Search view'] },
          { title: 'Add menus and actions', date: 21, est: 60 },
        ],
      },
      {
        title: 'Complete a practice project',
        description: 'A small library app, tested and documented.',
        due: 55,
        tasks: [
          { title: 'Build a small library application', date: 35, due: 40, est: 600 },
          { title: 'Test functionality', date: 45, est: 120 },
          { title: 'Fix errors', date: 48, est: 120 },
          { title: 'Document the project', est: 90 },
        ],
      },
    ],
  },
  {
    goal: {
      title: 'Run a 10K',
      description: 'Finish a 10 km race without walking.',
      category: 'Health',
      icon: 'dumbbell',
      color: '#8baf91',
      priority: 'medium',
      start: -21,
      target: 40,
      notes: 'Easy runs should feel conversational. Stretch after every run.',
    },
    calendar: 'Fitness',
    milestones: [
      {
        title: 'Build a base',
        due: -1,
        tasks: [
          { title: 'Buy proper running shoes', date: -20, done: true },
          { title: 'Easy run 3 km', date: -18, done: true, est: 25, actual: 28 },
          { title: 'Easy run 3 km', date: -14, done: true, est: 25, actual: 24 },
          { title: 'Easy run 4 km', date: -9, done: true, est: 30, actual: 33 },
        ],
      },
      {
        title: 'Build endurance',
        due: 20,
        tasks: [
          { title: 'Run 5 km', date: 1, start: '07:00', end: '07:45', est: 45 },
          { title: 'Intervals 6 × 400 m', date: 3, start: '07:00', end: '07:45', est: 45 },
          { title: 'Long run 7 km', date: 6, start: '07:00', end: '08:00', est: 60 },
          { title: 'Long run 8 km', date: 13, start: '07:00', end: '08:15', est: 75 },
        ],
      },
      {
        title: 'Race preparation',
        due: 40,
        tasks: [
          { title: 'Register for a 10K race', date: 7, priority: 'high' },
          { title: 'Taper week — short easy runs', date: 33, due: 38 },
          { title: 'Race day 🏁', date: 40, start: '07:30', end: '09:00', priority: 'urgent' },
        ],
      },
    ],
  },
  {
    goal: {
      title: 'Build my portfolio website',
      description: 'A simple site showing my best projects, to share with recruiters.',
      category: 'Career',
      icon: 'briefcase',
      color: '#91b5d3',
      priority: 'medium',
      start: -25,
      target: 90,
      status: 'paused',
    },
    calendar: 'Work',
    milestones: [
      {
        title: 'Plan the content',
        due: -5,
        tasks: [
          { title: 'List my 5 best projects', date: -20, done: true },
          { title: 'Write a short bio' },
        ],
      },
      { title: 'Design and build', description: 'Pick a template, then build it.', due: 60, tasks: [] },
    ],
  },
  {
    goal: {
      title: 'Read 6 books this year',
      description: 'Make reading a habit again.',
      category: 'Personal',
      icon: 'book',
      color: '#e6c477',
      priority: 'low',
      start: -150,
      target: -5,
      status: 'completed',
    },
    calendar: 'Personal',
    loose: [
      { title: 'Read: Atomic Habits', date: -140, done: true },
      { title: 'Read: Deep Work', date: -110, done: true },
      { title: 'Read: The Pragmatic Programmer', date: -80, done: true },
      { title: 'Read: Clean Code', date: -55, done: true },
      { title: 'Read: Make Time', date: -30, done: true },
      { title: 'Read: Four Thousand Weeks', date: -8, done: true },
    ],
    milestones: [],
  },
]

export const SAMPLE_TITLES = new Set(SAMPLES.map((s) => s.goal.title))

export function seedSampleGoals() {
  const goals = useGoalStore()
  const tasks = useTaskStore()
  const collections = useCollectionsStore()
  const today = todayKey()
  const d = (n) => (n === undefined ? null : addDays(today, n))
  const calId = (name) => collections.sortedCalendars.find((c) => c.name === name)?.id ?? collections.defaultCalendarId
  const existing = new Set(goals.goals.map((g) => g.title))
  let created = 0
  let taskCount = 0

  for (const s of SAMPLES) {
    if (existing.has(s.goal.title)) continue
    const g = s.goal
    const goal = goals.createGoal({
      title: g.title,
      description: g.description,
      category: g.category,
      icon: g.icon,
      color: g.color,
      priority: g.priority,
      startDate: d(g.start),
      targetDate: d(g.target),
      notes: g.notes ?? '',
    })
    const add = (t, milestoneId) => {
      const date = d(t.date)
      tasks.createTask(
        {
          title: t.title,
          startDate: date,
          dueDate: t.due !== undefined ? d(t.due) : date,
          startTime: t.start ?? null,
          endTime: t.end ?? null,
          priority: t.priority ?? 'medium',
          status: t.done ? 'completed' : 'todo',
          completedAt: t.done ? `${date ?? today}T18:00:00.000Z` : null,
          subtasks: (t.subtasks ?? []).map((title) => ({ id: uid(), title, done: false })),
          estimateMinutes: t.est ?? null,
          actualMinutes: t.actual ?? null,
          goalId: goal.id,
          milestoneId,
          calendarId: calId(s.calendar),
        },
        calId(s.calendar),
      )
      taskCount++
    }
    for (const m of s.milestones) {
      const ms = goals.createMilestone(goal.id, { title: m.title, description: m.description ?? '', dueDate: d(m.due) })
      m.tasks.forEach((t) => add(t, ms.id))
    }
    s.loose?.forEach((t) => add(t, null))
    if (g.status && g.status !== 'active') goals.setStatus(goal.id, g.status)
    created++
  }
  const msg = created ? `added ${created} sample goals with ${taskCount} tasks` : 'sample goals are already there'
  console.info(`[daynest] ${msg}`)
  return msg
}

/** Removes the sample goals, their milestones and their tasks. */
export function clearSampleGoals() {
  const goals = useGoalStore()
  const samples = goals.goals.filter((g) => SAMPLE_TITLES.has(g.title))
  for (const g of samples) goals.deleteGoal(g.id, { deleteTasks: true })
  const msg = `removed ${samples.length} sample goals`
  console.info(`[daynest] ${msg}`)
  return msg
}
