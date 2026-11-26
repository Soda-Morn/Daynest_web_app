import { useRouter } from 'vue-router'
import { useGoalStore } from '@/stores/goals'
import { useTaskStore } from '@/stores/tasks'
import { useToast } from './useToast'
import { confirmDialog } from './useDialogs'
import { t } from '@/i18n'

/**
 * UI-facing goal operations: confirmations, toasts and undo around the goal
 * store, so every screen behaves the same. Deleting never loses tasks: they
 * stay in My Tasks / the goal, and every destructive step can be undone.
 */
export function useGoalActions() {
  const goals = useGoalStore()
  const tasks = useTaskStore()
  const toast = useToast()
  const router = useRouter()

  function setStatus(goal, status) {
    goals.setStatus(goal.id, status)
    const prev = goal.status
    toast.undoable(t(`goals.toast.${status}`), () => goals.setStatus(goal.id, prev))
  }

  async function removeGoal(goal) {
    const n = goals.tasksOf(goal.id).length
    const ok = await confirmDialog({
      title: t('goals.confirm.deleteTitle', { title: goal.title }),
      message: n ? t('goals.confirm.deleteGoalWithTasks', { count: n }) : t('goals.confirm.deleteGoalEmpty'),
      confirmLabel: t('goals.detail.deleteGoal'),
      danger: true,
    })
    if (!ok) return false
    const snap = goals.deleteGoal(goal.id)
    void router.push('/goals')
    toast.undoable(t('goals.toast.goalDeleted'), () => {
      goals.restoreGoal(snap)
      void router.push(`/goals/${goal.id}`)
    })
    return true
  }

  async function removeMilestone(m) {
    const n = goals.tasksOf(m.goalId).filter((x) => x.milestoneId === m.id).length
    const ok = await confirmDialog({
      title: t('goals.confirm.deleteTitle', { title: m.title }),
      message: n ? t('goals.confirm.milestoneTasksStay', { count: n }) : t('goals.confirm.milestoneNoTasks'),
      confirmLabel: t('common.actions.delete'),
      danger: true,
    })
    if (!ok) return
    const snap = goals.deleteMilestone(m.id)
    toast.undoable(t('goals.toast.milestoneDeleted'), () => goals.restoreMilestone(snap))
  }

  /**
   * Ticks a milestone off. Its progress follows its tasks, so with open tasks
   * this offers to complete them; an empty milestone is simply marked done.
   */
  async function toggleMilestone(m) {
    const p = goals.milestoneProgress(m.id)
    if (!p.total) {
      goals.toggleMilestone(m.id)
      return
    }
    if (p.complete) {
      toast.show(t('goals.toast.reopenHint'))
      return
    }
    const open = goals.tasksOf(m.goalId).filter((x) => x.milestoneId === m.id && x.status !== 'completed' && x.status !== 'cancelled')
    const ok = await confirmDialog({
      title: t('goals.confirm.completeTitle', { title: m.title }),
      message: t('goals.confirm.completeMessage', { count: open.length }),
      confirmLabel: t('goals.confirm.complete'),
    })
    if (!ok) return
    const snap = tasks.patchTasks(
      open.map((x) => x.id),
      { status: 'completed', completedAt: new Date().toISOString() },
    )
    toast.undoable(t('goals.toast.milestoneCompleted'), () => tasks.restore(snap))
  }

  /** Moves a task to another milestone of its goal (null = no milestone), with undo. */
  function moveTask(task, milestoneId) {
    const snap = goals.assignTasks([task.id], task.goalId, milestoneId)
    const to = milestoneId ? goals.milestoneById.get(milestoneId)?.title : t('goals.milestone.none')
    toast.undoable(t('goals.toast.movedTo', { name: to }), () => tasks.restore(snap))
  }

  return { setStatus, removeGoal, removeMilestone, toggleMilestone, moveTask }
}
