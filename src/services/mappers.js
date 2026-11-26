import { DEFAULT_SETTINGS } from '@/constants'

/**
 * Converts between the app's data model and database rows.
 * `user_id` is never sent: the database fills it from the signed-in user
 * (default auth.uid()) and RLS rejects anything else.
 */

/* ---------- tasks ---------- */

/** Columns read from the server (no user_id, no generated columns). */
export const TASK_COLUMNS =
  'id,list_id,category_id,goal_id,milestone_id,estimate_minutes,actual_minutes,title,description,start_date,due_date,start_time,end_time,priority,status,completed_at,position,subtasks,recurrence,overrides,reminder_offsets,rev,created_at,updated_at,deleted_at'

const hhmm = (t) => (t ? t.slice(0, 5) : null)

export function taskToRow(t) {
  return {
    id: t.id,
    list_id: t.listId,
    category_id: t.calendarId || null,
    goal_id: t.goalId ?? null,
    milestone_id: t.goalId ? (t.milestoneId ?? null) : null,
    estimate_minutes: t.estimateMinutes ?? null,
    actual_minutes: t.actualMinutes ?? null,
    title: t.title,
    description: t.description,
    start_date: t.startDate,
    due_date: t.dueDate,
    start_time: t.startTime,
    end_time: t.endTime,
    priority: t.priority,
    status: t.status,
    completed_at: t.completedAt,
    position: t.order,
    subtasks: t.subtasks,
    recurrence: t.recurrence,
    overrides: t.overrides,
    reminder_offsets: t.reminders,
    rev: t.rev ?? 1,
    created_at: t.createdAt,
    updated_at: t.updatedAt,
  }
}

export function rowToTask(r) {
  return {
    id: r.id,
    title: r.title,
    description: r.description ?? '',
    startDate: r.start_date,
    dueDate: r.due_date,
    startTime: hhmm(r.start_time),
    endTime: hhmm(r.end_time),
    priority: r.priority,
    calendarId: r.category_id ?? '',
    listId: r.list_id,
    goalId: r.goal_id ?? null,
    milestoneId: r.milestone_id ?? null,
    estimateMinutes: r.estimate_minutes ?? null,
    actualMinutes: r.actual_minutes ?? null,
    status: r.status,
    subtasks: r.subtasks ?? [],
    recurrence: r.recurrence ?? null,
    overrides: r.overrides ?? {},
    reminders: r.reminder_offsets ?? [],
    order: Number(r.position) || 0,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    completedAt: r.completed_at,
    rev: r.rev,
  }
}

/* ---------- categories (calendars) ---------- */

export const CATEGORY_COLUMNS = 'id,name,color,is_visible,position,created_at,updated_at,deleted_at'

export const calendarToRow = (c) => ({
  id: c.id,
  name: c.name,
  color: c.color,
  is_visible: c.visible,
  position: c.order,
  created_at: c.createdAt,
})

export const rowToCalendar = (r) => ({
  id: r.id,
  name: r.name,
  color: r.color,
  visible: r.is_visible,
  order: r.position,
  createdAt: r.created_at,
})

/* ---------- lists ---------- */

export const LIST_COLUMNS = 'id,name,color,position,created_at,updated_at,deleted_at'

export const listToRow = (l) => ({ id: l.id, name: l.name, color: l.color, position: l.order, created_at: l.createdAt })

export const rowToList = (r) => ({ id: r.id, name: r.name, color: r.color, order: r.position, createdAt: r.created_at })

/* ---------- goals ---------- */

export const GOAL_COLUMNS =
  'id,title,description,category,start_date,target_date,priority,color,icon,notes,status,position,completed_at,created_at,updated_at,deleted_at'

export const goalToRow = (g) => ({
  id: g.id,
  title: g.title,
  description: g.description,
  category: g.category,
  start_date: g.startDate,
  target_date: g.targetDate,
  priority: g.priority,
  color: g.color,
  icon: g.icon,
  notes: g.notes,
  status: g.status,
  position: g.order,
  completed_at: g.completedAt,
  created_at: g.createdAt,
})

export const rowToGoal = (r) => ({
  id: r.id,
  title: r.title,
  description: r.description ?? '',
  category: r.category ?? '',
  startDate: r.start_date,
  targetDate: r.target_date,
  priority: r.priority,
  color: r.color,
  icon: r.icon,
  notes: r.notes ?? '',
  status: r.status,
  order: r.position,
  completedAt: r.completed_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

/* ---------- goal milestones ---------- */

export const MILESTONE_COLUMNS = 'id,goal_id,title,description,due_date,position,completed_at,created_at,updated_at,deleted_at'

export const milestoneToRow = (m) => ({
  id: m.id,
  goal_id: m.goalId,
  title: m.title,
  description: m.description,
  due_date: m.dueDate,
  position: m.order,
  completed_at: m.completedAt,
  created_at: m.createdAt,
})

export const rowToMilestone = (r) => ({
  id: r.id,
  goalId: r.goal_id,
  title: r.title,
  description: r.description ?? '',
  dueDate: r.due_date,
  order: r.position,
  completedAt: r.completed_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

/* ---------- habits ---------- */

export const HABIT_COLUMNS = 'id,name,description,frequency,target,color,time,created_at,updated_at,deleted_at'

export const habitToRow = (h) => ({
  id: h.id,
  name: h.name,
  description: h.description,
  frequency: h.frequency,
  target: h.target,
  color: h.color,
  time: h.time ?? null,
  created_at: h.createdAt,
})

export const rowToHabit = (r) => ({
  id: r.id,
  name: r.name,
  description: r.description ?? '',
  frequency: r.frequency,
  target: r.target,
  color: r.color ?? null,
  time: hhmm(r.time),
  createdAt: r.created_at,
})

/* ---------- habit logs (one per habit per day) ---------- */

export const HABIT_LOG_COLUMNS = 'id,habit_id,completed_date,completed,updated_at'

export const habitLogKey = (habitId, date) => `${habitId}:${date}`

/** `id` is left to the database: rows are matched on (habit_id, completed_date). */
export const habitLogToRow = (l) => ({ habit_id: l.habitId, completed_date: l.date, completed: l.completed })

export const rowToHabitLog = (r) => ({
  key: habitLogKey(r.habit_id, r.completed_date),
  habitId: r.habit_id,
  date: r.completed_date,
  completed: r.completed,
})

/* ---------- settings (user_settings + profile name) ---------- */

export const SETTINGS_COLUMNS = 'theme,week_start,time_format,timezone,preferences,updated_at'

const PREF_KEYS = ['defaultCalendarId', 'sidebarCollapsed', 'calendarView', 'calendarViewMobile', 'remindersEnabled', 'defaultReminder', 'language']

export function settingsToRow(s) {
  const preferences = {}
  for (const k of PREF_KEYS) preferences[k] = s[k]
  return {
    theme: s.theme,
    week_start: s.weekStartsOn,
    time_format: s.timeFormat,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    preferences,
  }
}

export function rowToSettings(r, fullName) {
  const p = r.preferences ?? {}
  const out = { ...DEFAULT_SETTINGS, theme: r.theme, weekStartsOn: r.week_start, timeFormat: r.time_format, userName: fullName ?? '' }
  for (const k of PREF_KEYS) if (p[k] !== undefined) out[k] = p[k]
  return out
}
