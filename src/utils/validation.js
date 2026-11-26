import { isValidKey, isValidTime, timeToMinutes } from './date'
import { DESCRIPTION_MAX, TITLE_MAX } from './task'
import { t } from '@/i18n'

/**
 * Centralised validation/normalisation. Every task that enters the store —
 * from the UI, an import file, or the database — passes through here, so the
 * rest of the app can trust the shape of its data.
 */

export function uid() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

const PRIORITIES = ['low', 'medium', 'high', 'urgent']
const STATUSES = ['todo', 'in_progress', 'completed', 'cancelled']

export class ValidationError extends Error {}

function normalizeRule(r) {
  if (!r || typeof r !== 'object') return null
  const rule = r
  if (!rule.freq || !['daily', 'weekly', 'monthly', 'yearly'].includes(rule.freq)) return null
  return {
    freq: rule.freq,
    interval: Math.min(999, Math.max(1, Math.floor(Number(rule.interval) || 1))),
    byWeekday: Array.isArray(rule.byWeekday) ? rule.byWeekday.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : undefined,
    lastDayOfMonth: rule.freq === 'monthly' && rule.lastDayOfMonth ? true : undefined,
    until: isValidKey(rule.until) ? rule.until : null,
    count: rule.count && rule.count > 0 ? Math.floor(rule.count) : null,
  }
}

/** A duration in whole minutes (0 – 100000), or null when unset. */
function minutes(v) {
  if (v === null || v === undefined || v === '') return null
  const n = Math.round(Number(v))
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 100_000) : null
}

/** Returns a clean copy of the task or throws ValidationError. */
export function normalizeTask(input) {
  const title = String(input.title ?? '')
    .trim()
    .slice(0, TITLE_MAX)
  if (!title) throw new ValidationError(t('tasks.validation.titleRequired'))
  let startDate = isValidKey(input.startDate) ? input.startDate : null
  let dueDate = isValidKey(input.dueDate) ? input.dueDate : null
  if (startDate && dueDate && dueDate < startDate) [startDate, dueDate] = [dueDate, startDate]
  const startTime = (startDate || dueDate) && isValidTime(input.startTime) ? input.startTime : null
  let endTime = startTime && isValidTime(input.endTime) ? input.endTime : null
  if (startTime && endTime && timeToMinutes(endTime) <= timeToMinutes(startTime) && !(startDate && dueDate && dueDate > startDate))
    endTime = null
  const status = STATUSES.includes(input.status) ? input.status : 'todo'
  const recurrence = startDate || dueDate ? normalizeRule(input.recurrence) : null
  const goalId = input.goalId ? String(input.goalId) : null
  return {
    id: input.id || uid(),
    title,
    description: String(input.description ?? '').slice(0, DESCRIPTION_MAX),
    startDate,
    dueDate,
    startTime,
    endTime,
    priority: PRIORITIES.includes(input.priority) ? input.priority : 'medium',
    calendarId: String(input.calendarId ?? ''),
    listId: input.listId ? String(input.listId) : null,
    // Goal planner: a milestone only exists inside its goal.
    goalId,
    milestoneId: goalId && input.milestoneId ? String(input.milestoneId) : null,
    estimateMinutes: minutes(input.estimateMinutes),
    actualMinutes: minutes(input.actualMinutes),
    status,
    subtasks: Array.isArray(input.subtasks)
      ? input.subtasks
          .filter((s) => s && String(s.title ?? '').trim())
          .map((s) => ({ id: s.id || uid(), title: String(s.title).trim().slice(0, TITLE_MAX), done: !!s.done }))
      : [],
    recurrence,
    overrides: recurrence && input.overrides && typeof input.overrides === 'object' ? input.overrides : {},
    reminders: Array.isArray(input.reminders)
      ? [...new Set(input.reminders.filter((n) => Number.isFinite(n) && n >= 0))].sort((a, b) => a - b)
      : [],
    order: Number.isFinite(input.order) ? input.order : Date.now(),
    createdAt: input.createdAt || new Date().toISOString(),
    updatedAt: input.updatedAt || new Date().toISOString(),
    completedAt: status === 'completed' ? input.completedAt || new Date().toISOString() : null,
    rev: Number.isFinite(input.rev) && input.rev > 0 ? Math.floor(input.rev) : 0,
  }
}

export function normalizeName(name, existing, selfId) {
  const clean = String(name ?? '')
    .trim()
    .slice(0, 60)
  if (!clean) throw new ValidationError(t('nav.collections.nameRequired'))
  if (existing.some((e) => e.id !== selfId && e.name.toLowerCase() === clean.toLowerCase())) {
    throw new ValidationError(t('nav.collections.nameExists', { name: clean }))
  }
  return clean
}

export function isCalendar(x) {
  const c = x
  return !!c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.color === 'string'
}

export function isList(x) {
  const l = x
  return !!l && typeof l.id === 'string' && typeof l.name === 'string'
}
