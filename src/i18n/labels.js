import { t } from './index'

/**
 * Translated labels for values that are stored in English-independent form
 * (priority, status, reminder offsets, palette colours). Call them at render
 * time (in templates or computeds) so they follow the current language.
 */

export const priorityLabel = (p) => t(`common.priority.${p}`)
export const statusLabel = (s) => t(`common.status.${s}`)
export const colorName = (c) => (c?.key ? t(`common.colors.${c.key}`) : (c?.name ?? ''))

/** "At start time", "15 minutes before", "1 hour before", "1 day before"… */
export function reminderLabel(m) {
  if (m === 0) return t('common.reminder.atStart')
  if (m % (24 * 60) === 0) return t('common.reminder.daysBefore', { count: m / (24 * 60) })
  if (m % 60 === 0) return t('common.reminder.hoursBefore', { count: m / 60 })
  return t('common.reminder.minutesBefore', { count: m })
}
