import { useRouter } from 'vue-router'
import { useGoalStore } from '@/stores/goals'
import { useTaskStore } from '@/stores/tasks'
import { useToast } from './useToast'
import { confirmDialog } from './useDialogs'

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
    const msg = { completed: 'Goal completed — well done!', archived: 'Goal archived', paused: 'Goal paused', active: 'Goal is active again' }[status]
    toast.undoable(msg, () => goals.setStatus(goal.id, prev))
  }

  async function removeGoal(goal) {
    const n = goals.tasksOf(goal.id).length
    const ok = await confirmDialog({
      title: `Delete “${goal.title}”?`,
      message: n
        ? `Its milestones are deleted. Its ${n} task${n === 1 ? '' : 's'} are kept in My Tasks. Tip: archive it instead to keep everything.`
        : 'Its milestones are deleted too. Tip: archive it instead to keep it.',
      confirmLabel: 'Delete goal',
      danger: true,
    })
    if (!ok) return false
    const snap = goals.deleteGoal(goal.id)
    void router.push('/goals')
    toast.undoable('Goal deleted', () => {
      goals.restoreGoal(snap)
      void router.push(`/goals/${goal.id}`)
    })
    return true
  }

  async function removeMilestone(m) {
    const n = goals.tasksOf(m.goalId).filter((t) => t.milestoneId === m.id).length
    const ok = await confirmDialog({
      title: `Delete “${m.title}”?`,
      message: n ? `Its ${n} task${n === 1 ? '' : 's'} stay in this goal, under “No milestone”.` : 'This milestone has no tasks.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    const snap = goals.deleteMilestone(m.id)
    toast.undoable('Milestone deleted', () => goals.restoreMilestone(snap))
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
      toast.show('Reopen one of its tasks to reopen this milestone.')
      return
    }
    const open = goals.tasksOf(m.goalId).filter((t) => t.milestoneId === m.id && t.status !== 'completed' && t.status !== 'cancelled')
    const ok = await confirmDialog({
      title: `Complete “${m.title}”?`,
      message: `This marks its ${open.length} remaining task${open.length === 1 ? '' : 's'} as completed.`,
      confirmLabel: 'Complete',
    })
    if (!ok) return
    const snap = tasks.patchTasks(
      open.map((t) => t.id),
      { status: 'completed', completedAt: new Date().toISOString() },
    )
    toast.undoable('Milestone completed', () => tasks.restore(snap))
  }

  /** Moves a task to another milestone of its goal (null = no milestone), with undo. */
  function moveTask(task, milestoneId) {
    const snap = goals.assignTasks([task.id], task.goalId, milestoneId)
    const to = milestoneId ? goals.milestoneById.get(milestoneId)?.title : 'No milestone'
    toast.undoable(`Moved to “${to}”`, () => tasks.restore(snap))
  }

  return { setStatus, removeGoal, removeMilestone, toggleMilestone, moveTask }
}
