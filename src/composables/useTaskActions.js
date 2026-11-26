import { useTaskStore } from '@/stores/tasks'
import { useCollectionsStore } from '@/stores/collections'
import { useUiStore } from '@/stores/ui'
import { useSettingsStore } from '@/stores/settings'
import { useToast } from './useToast'
import { chooseScope, confirmDialog } from './useDialogs'
import { relativeDayLabel } from '@/utils/date'
import { ValidationError } from '@/utils/validation'
import { t } from '@/i18n'

/**
 * UI-facing task operations: wraps store mutations with confirmation,
 * recurring-scope prompts, toasts and undo. Components call these instead of
 * the store directly so behaviour is identical everywhere.
 */
export function useTaskActions() {
  const store = useTaskStore()
  const collections = useCollectionsStore()
  const ui = useUiStore()
  const settings = useSettingsStore()
  const toast = useToast()

  function guard(fn) {
    try {
      return fn()
    } catch (e) {
      toast.error(e instanceof ValidationError ? e.message : t('common.errors.generic'))
      if (!(e instanceof ValidationError)) console.error(e)
      return undefined
    }
  }

  function create(draft, opts = {}) {
    return guard(() => {
      // Duplicate prevention: ignore an identical submit (double Enter/tap).
      const sig = [draft.title.trim(), draft.startDate, draft.startTime, draft.listId].join('|')
      const recent =
        lastCreated && lastCreated.sig === sig && Date.now() - lastCreated.at < DUPLICATE_WINDOW_MS ? store.get(lastCreated.id) : undefined
      if (recent) return recent
      const def = settings.settings.defaultReminder
      if (def !== null && draft.startTime && !draft.reminders?.length) draft = { ...draft, reminders: [def] }
      const { task, snapshot } = store.createTask(draft, collections.defaultCalendarId)
      lastCreated = { sig, at: Date.now(), id: task.id }
      if (!opts.silent) {
        const msg = task.startDate ? t('tasks.toast.addedOn', { day: relativeDayLabel(task.startDate, ui.today) }) : t('tasks.toast.added')
        toast.undoable(msg, () => store.restore(snapshot))
      }
      return task
    })
  }

  async function update(inst, patch, scope) {
    let s = scope
    if (!s && inst.occurrence) {
      const c = await chooseScope({ title: t('tasks.dialogs.editRecurring'), verb: t('tasks.dialogs.applyTo') })
      if (!c) return false
      s = c
    }
    return !!guard(() => store.updateInstance(inst, patch, s ?? 'this'))
  }

  /** One-click completion with undo. */
  function toggleComplete(inst) {
    const done = inst.status !== 'completed'
    guard(() => {
      const snap = store.setCompleted(inst, done)
      if (done) toast.undoable(t('tasks.toast.completed', { title: truncate(inst.title) }), () => store.restore(snap))
    })
  }

  async function remove(inst) {
    let scope = 'all'
    if (inst.occurrence) {
      const c = await chooseScope({ title: t('tasks.dialogs.deleteRecurring'), verb: t('common.actions.delete') })
      if (!c) return false
      scope = c
    } else {
      const ok = await confirmDialog({
        title: t('tasks.dialogs.deleteTitle'),
        message: t('tasks.dialogs.deleteMessage', { title: truncate(inst.title, 60) }),
        confirmLabel: t('common.actions.delete'),
        danger: true,
      })
      if (!ok) return false
    }
    const snap = guard(() => store.deleteInstance(inst, scope))
    if (snap) {
      if (ui.detailKey === inst.key) ui.closeTask()
      toast.undoable(t('tasks.toast.deleted'), () => store.restore(snap))
    }
    return true
  }

  function duplicate(inst) {
    guard(() => {
      const { task, snapshot } = store.duplicateInstance(inst)
      toast.undoable(t('tasks.toast.duplicated'), () => store.restore(snapshot))
      ui.detailKey = task.recurrence && task.startDate ? `${task.id}@${task.startDate}` : task.id
    })
  }

  /** Reschedule (drag & drop, quick date menu). Recurring: only this occurrence. */
  function move(inst, date, times) {
    guard(() => {
      if (date === null) {
        if (inst.occurrence) {
          toast.show(t('tasks.recurringNeedsDate'))
          return
        }
        const snap = store.updateInstance(inst, { startDate: null, dueDate: null, startTime: null, endTime: null })
        toast.undoable(t('tasks.toast.dateRemoved'), () => store.restore(snap))
        return
      }
      if (date === inst.startDate && (!times || (times.startTime === inst.startTime && times.endTime === inst.endTime))) return
      const snap = store.moveInstance(inst, date, times)
      const label = relativeDayLabel(date, ui.today)
      toast.undoable(t(inst.occurrence ? 'tasks.toast.movedToOccurrence' : 'tasks.toast.movedTo', { day: label }), () => store.restore(snap))
    })
  }

  return { create, update, toggleComplete, remove, duplicate, move }
}

const DUPLICATE_WINDOW_MS = 2000
let lastCreated = null

function truncate(s, n = 32) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}
