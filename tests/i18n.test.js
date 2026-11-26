import { afterEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { allMessages, locale, setLocale, t } from '@/i18n'
import { priorityLabel, reminderLabel, statusLabel } from '@/i18n/labels'
import { formatDate, formatHourLabel, formatTime, relativeDayLabel, weekdayNames } from '@/utils/date'
import { useSettingsStore } from '@/stores/settings'
import { rowToSettings, settingsToRow } from '@/services/mappers'
import { DEFAULT_SETTINGS } from '@/constants'

const PLURAL = new Set(['one', 'other'])
function flatten(obj, prefix = '', out = new Set()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).every((x) => PLURAL.has(x))) flatten(v, key, out)
    else out.add(key)
  }
  return out
}

describe('i18n core', () => {
  afterEach(() => setLocale('en'))

  it('has the same keys in English and Khmer', () => {
    const m = allMessages()
    const en = flatten(m.en)
    const km = flatten(m.km)
    expect([...en].filter((k) => !km.has(k))).toEqual([])
    expect([...km].filter((k) => !en.has(k))).toEqual([])
  })

  it('translates, interpolates, pluralizes and falls back', () => {
    expect(t('common.actions.save')).toBe('Save')
    expect(t('common.count.tasks', { count: 1 })).toBe('1 task')
    expect(t('common.count.tasks', { count: 3 })).toBe('3 tasks')
    setLocale('km')
    expect(locale.value).toBe('km')
    expect(document.documentElement.lang).toBe('km')
    expect(t('common.actions.save')).toBe('រក្សាទុក')
    expect(t('common.count.tasks', { count: 3 })).toBe('កិច្ចការ 3')
    expect(t('nope.missing')).toBe('nope.missing')
  })

  it('remembers the choice on this device', () => {
    setLocale('km')
    expect(localStorage.getItem('daynest.lang')).toBe('km')
    setLocale('fr') // unsupported: ignored
    expect(locale.value).toBe('km')
  })

  it('localizes labels, dates and times without changing stored values', () => {
    expect(priorityLabel('urgent')).toBe('Urgent')
    expect(reminderLabel(15)).toBe('15 minutes before')
    expect(reminderLabel(60)).toBe('1 hour before')
    expect(relativeDayLabel('2026-11-27', '2026-11-26')).toBe('Tomorrow')
    expect(formatTime('21:30')).toBe('9:30pm')
    expect(formatHourLabel(9, '12h')).toBe('9 AM')

    setLocale('km')
    expect(priorityLabel('urgent')).toBe('បន្ទាន់')
    expect(statusLabel('completed')).toBe('បានបញ្ចប់')
    expect(reminderLabel(60)).toBe('1 ម៉ោងមុន')
    expect(relativeDayLabel('2026-11-27', '2026-11-26')).toBe('ថ្ងៃស្អែក')
    expect(formatDate('2026-11-26', { month: 'long' })).toBe('វិច្ឆិកា')
    expect(weekdayNames(0)).toEqual(['អា', 'ច', 'អ', 'ពុ', 'ព្រ', 'សុ', 'ស'])
    expect(formatTime('21:30')).toBe('9:30 ល្ងាច')
    expect(formatTime('09:00')).toBe('9 ព្រឹក')
    expect(formatTime('21:30', '24h')).toBe('21:30')
    expect(formatHourLabel(9, '12h')).toBe('9 ព្រឹក')
  })
})

describe('language preference', () => {
  afterEach(() => setLocale('en'))

  it('is saved to the account settings and restored from them', () => {
    setActivePinia(createPinia())
    const s = useSettingsStore()
    s.hydrate({ ...DEFAULT_SETTINGS })
    s.setLanguage('km', true)
    expect(locale.value).toBe('km')
    expect(s.settings.language).toBe('km')
    // Round-trips through user_settings.preferences.
    const row = settingsToRow(s.settings)
    expect(row.preferences.language).toBe('km')
    expect(rowToSettings({ ...row, week_start: 0, time_format: '12h' }, null).language).toBe('km')

    // Another device / a later session: the account's language is applied.
    setLocale('en')
    setActivePinia(createPinia())
    useSettingsStore().hydrate({ ...DEFAULT_SETTINGS, language: 'km' })
    expect(locale.value).toBe('km')
  })

  it('keeps this device’s language when the account never chose one, and never writes on sign-out', () => {
    setActivePinia(createPinia())
    setLocale('km')
    const s = useSettingsStore()
    s.hydrate({ ...DEFAULT_SETTINGS }) // language: null
    expect(locale.value).toBe('km')
    s.hydrate(undefined) // sign-out
    expect(locale.value).toBe('km')
  })

  it('a choice made before signing in wins and is saved to the account', () => {
    setActivePinia(createPinia())
    const s = useSettingsStore()
    s.setLanguage('km', false) // on the sign-in page
    expect(locale.value).toBe('km')
    s.hydrate({ ...DEFAULT_SETTINGS, language: 'en' }) // account had English
    expect(locale.value).toBe('km')
    expect(s.settings.language).toBe('km')
  })
})
