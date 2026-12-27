/**
 * Date helpers working on local calendar dates ("YYYY-MM-DD").
 * Everything is done with integer y/m/d arithmetic or local Date objects at
 * noon, so daylight-saving transitions can never shift a day.
 */

import { intlLocale, locale, t as tr } from '@/i18n'

const pad = (n) => (n < 10 ? '0' + n : String(n))

export function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromKey(key) {
  const y = +key.slice(0, 4)
  const m = +key.slice(5, 7)
  const d = +key.slice(8, 10)
  return new Date(y, m - 1, d, 12)
}

export function isValidKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false
  const d = fromKey(key)
  return toKey(d) === key
}

export function makeKey(y, m0, d) {
  return toKey(new Date(y, m0, d, 12))
}

export function todayKey(now = new Date()) {
  return toKey(now)
}

export function addDays(key, n) {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}

export function daysInMonth(y, m0) {
  return new Date(y, m0 + 1, 0).getDate()
}

/** Adds months, clamping the day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(key, n) {
  const d = fromKey(key)
  const day = d.getDate()
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1, 12)
  target.setDate(Math.min(day, daysInMonth(target.getFullYear(), target.getMonth())))
  return toKey(target)
}

export function addYears(key, n) {
  return addMonths(key, n * 12)
}

/** Whole days from a to b (b - a). */
export function diffDays(a, b) {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000)
}

export function weekday(key) {
  return fromKey(key).getDay()
}

export function startOfWeek(key, weekStartsOn) {
  const wd = weekday(key)
  return addDays(key, -((wd - weekStartsOn + 7) % 7))
}

export function startOfMonth(key) {
  return key.slice(0, 8) + '01'
}

export function endOfMonth(key) {
  const d = fromKey(key)
  return makeKey(d.getFullYear(), d.getMonth(), daysInMonth(d.getFullYear(), d.getMonth()))
}

/** Inclusive list of keys from start to end. */
export function eachDay(start, end) {
  const out = []
  const d = fromKey(start)
  const last = fromKey(end).getTime()
  while (d.getTime() <= last) {
    out.push(toKey(d))
    d.setDate(d.getDate() + 1)
  }
  return out
}

/** Weeks (arrays of 7 keys) covering the month that contains `key`. */
export function monthGrid(key, weekStartsOn) {
  const first = startOfWeek(startOfMonth(key), weekStartsOn)
  const last = endOfMonth(key)
  const weeks = []
  let cursor = first
  while (cursor <= last || weeks.length < 5) {
    const week = []
    for (let i = 0; i < 7; i++) {
      week.push(cursor)
      cursor = addDays(cursor, 1)
    }
    weeks.push(week)
    if (weeks.length === 6) break
  }
  return weeks
}

export function isSameMonth(a, b) {
  return a.slice(0, 7) === b.slice(0, 7)
}

export function minKey(a, b) {
  return a < b ? a : b
}

export function maxKey(a, b) {
  return a > b ? a : b
}

/* ---------- Time ---------- */

export function timeToMinutes(t) {
  return +t.slice(0, 2) * 60 + +t.slice(3, 5)
}

export function minutesToTime(min) {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)))
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

export function isValidTime(t) {
  return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
}

export function nowTime(now = new Date()) {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

/* ---------- Formatting (Intl formatters are cached; creating them is costly) ---------- */

/*
 * All display formatting follows the app language (Khmer month and weekday
 * names in Khmer). Stored values never change: dates stay "YYYY-MM-DD" and
 * times "HH:mm"; only what is shown is localized. Calendar stays Gregorian.
 */

const fmtCache = new Map()
function fmt(opts) {
  const lang = intlLocale.value
  const id = lang + JSON.stringify(opts)
  let f = fmtCache.get(id)
  if (!f) {
    f = new Intl.DateTimeFormat(lang, opts)
    fmtCache.set(id, f)
  }
  return f
}

/**
 * Khmer weekday abbreviations as Cambodians write them (Intl's short forms,
 * e.g. "ព្រហ", read oddly, and its narrow forms repeat "ព"). Sunday first.
 */
const KM_WEEKDAY_SHORT = ['អា', 'ច', 'អ', 'ពុ', 'ព្រ', 'សុ', 'ស']

export function formatDate(key, opts) {
  if (locale.value === 'km' && opts && Object.keys(opts).length === 1 && (opts.weekday === 'short' || opts.weekday === 'narrow')) {
    return KM_WEEKDAY_SHORT[fromKey(key).getDay()]
  }
  return fmt(opts).format(fromKey(key))
}

/** "9am" / "9:30pm" (Khmer: "9 ព្រឹក" / "9:30 ល្ងាច"); 24h shows "21:30". */
export function formatTime(t, format = '12h') {
  if (format === '24h') return t
  const h = +t.slice(0, 2)
  const m = t.slice(3, 5)
  const h12 = h % 12 === 0 ? 12 : h % 12
  const clock = m === '00' ? `${h12}` : `${h12}:${m}`
  if (locale.value === 'km') return `${clock} ${h < 12 ? tr('common.time.am') : tr('common.time.pm')}`
  return `${clock}${h < 12 ? 'am' : 'pm'}`
}

export function formatHourLabel(h, format) {
  if (format === '24h') return `${pad(h)}:00`
  const h12 = h % 12 === 0 ? 12 : h % 12
  if (locale.value === 'km') return `${h12} ${h < 12 ? tr('common.time.am') : tr('common.time.pm')}`
  return `${h12} ${h < 12 ? 'AM' : 'PM'}`
}

/** "Today", "Tomorrow", "Yesterday", weekday name within a week, otherwise "Nov 20". */
export function relativeDayLabel(key, today) {
  const diff = diffDays(today, key)
  if (diff === 0) return tr('common.date.today')
  if (diff === 1) return tr('common.date.tomorrow')
  if (diff === -1) return tr('common.date.yesterday')
  if (diff > 1 && diff < 7) return formatDate(key, { weekday: 'long' })
  const sameYear = key.slice(0, 4) === today.slice(0, 4)
  return formatDate(key, sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
}

/**
 * "Jan 14 · Tomorrow" when the day has a word (yesterday … next 6 days),
 * otherwise just the date ("Jan 14", or "Jan 14, 2027" in another year), so
 * far-off dates are not shown twice.
 */
export function dateWithRelative(key, today, sep = ' · ') {
  const diff = diffDays(today, key)
  const rel = relativeDayLabel(key, today)
  if (diff >= -1 && diff < 7) return `${formatDate(key, { month: 'short', day: 'numeric' })}${sep}${rel}`
  return rel
}

export function weekdayNames(weekStartsOn, style = 'short') {
  // 2023-01-01 was a Sunday.
  const base = '2023-01-01'
  return Array.from({ length: 7 }, (_, i) => formatDate(addDays(base, (i + weekStartsOn) % 7), { weekday: style }))
}
