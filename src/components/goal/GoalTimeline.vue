<script setup>
import { computed } from 'vue'
import { Check, Flag, Play } from 'lucide-vue-next'
import { useGoalStore } from '@/stores/goals'
import { useUiStore } from '@/stores/ui'
import { diffDays, formatDate } from '@/utils/date'
import { compareByDate } from '@/utils/task'
import { t } from '@/i18n'

/**
 * Roadmap: start → milestones (each with its task deadlines) → target.
 * Done stages are ticked, the current one is highlighted, later ones are quiet.
 */
const props = defineProps({
  goal: { type: Object, required: true },
  /** Task instances of the goal. */
  items: { type: Array, required: true },
})
const emit = defineEmits(['open'])
const goals = useGoalStore()
const ui = useUiStore()

const MAX_TASKS = 6
const fmt = (d) => formatDate(d, { month: 'short', day: 'numeric', year: d.slice(0, 4) !== ui.today.slice(0, 4) ? 'numeric' : undefined })
const dated = (list) => list.filter((i) => i.startDate || i.dueDate).sort(compareByDate)

const stages = computed(() => {
  const byMs = new Map()
  for (const i of props.items) {
    const m = goals.milestoneOfTask(i.task)
    const k = m?.id ?? ''
    const arr = byMs.get(k) ?? []
    arr.push(i)
    byMs.set(k, arr)
  }
  let currentFound = false
  const out = goals.milestonesOf(props.goal.id).map((m) => {
    const p = goals.milestoneProgress(m.id)
    const state = p.complete ? 'done' : currentFound ? 'next' : 'current'
    if (!p.complete) currentFound = true
    const tasks = dated(byMs.get(m.id) ?? [])
    return { id: m.id, title: m.title, date: m.dueDate, state, p, tasks: tasks.slice(0, MAX_TASKS), more: Math.max(0, tasks.length - MAX_TASKS) }
  })
  const loose = dated(byMs.get('') ?? [])
  if (loose.length) out.push({ id: 'none', title: t('goals.timeline.otherTasks'), date: null, state: 'next', p: null, tasks: loose.slice(0, MAX_TASKS), more: Math.max(0, loose.length - MAX_TASKS) })
  return out
})

const start = computed(() => props.goal.startDate ?? props.goal.createdAt?.slice(0, 10) ?? null)
const daysLeft = computed(() => (props.goal.targetDate ? diffDays(ui.today, props.goal.targetDate) : null))
const reached = computed(() => goals.goalProgress(props.goal.id).complete)
const daysLeftText = computed(() => {
  const d = daysLeft.value
  if (d === null) return ''
  return d < 0 ? t('goals.timeline.daysLate', { n: -d, count: -d }) : d === 0 ? t('goals.timeline.today') : t('goals.timeline.daysLeft', { n: d, count: d })
})
</script>

<template>
  <ol class="tl" :style="{ '--c': goal.color || 'var(--primary)' }">
    <li class="node done">
      <span class="pin"><Play /></span>
      <div class="content">
        <p class="n-title">{{ t('goals.timeline.start') }}</p>
        <p v-if="start" class="n-date">{{ fmt(start) }}</p>
      </div>
    </li>

    <li v-for="s in stages" :key="s.id" class="node" :class="s.state">
      <span class="pin"><Check v-if="s.state === 'done'" :stroke-width="3" /></span>
      <div class="content">
        <p class="n-title">{{ s.title }}<span v-if="s.state === 'current'" class="badge">{{ t('goals.timeline.now') }}</span></p>
        <p class="n-date">
          <span v-if="s.date" :class="{ late: s.date < ui.today && s.state !== 'done' }">{{ t('goals.timeline.due', { date: fmt(s.date) }) }}</span>
          <span v-if="s.p">{{ t('goals.progress.tasks', { done: s.p.done, total: s.p.total }) }}</span>
        </p>
        <ul v-if="s.tasks.length" class="tasks">
          <li v-for="task in s.tasks" :key="task.key">
            <button type="button" class="t-row" :class="{ done: task.status === 'completed', late: task.status !== 'completed' && (task.dueDate ?? task.startDate) < ui.today }" @click="emit('open', task)">
              <span class="t-date">{{ fmt(task.dueDate ?? task.startDate) }}</span>
              <span class="t-title">{{ task.title }}</span>
            </button>
          </li>
          <li v-if="s.more" class="t-more">{{ t('goals.timeline.more', { n: s.more }) }}</li>
        </ul>
      </div>
    </li>

    <li class="node end" :class="{ done: reached }">
      <span class="pin"><Flag /></span>
      <div class="content">
        <p class="n-title">{{ reached ? t('goals.timeline.reached') : t('goals.timeline.target') }}</p>
        <p class="n-date">
          <template v-if="goal.targetDate">
            {{ fmt(goal.targetDate) }}
            <span v-if="!reached && daysLeft !== null" :class="{ late: daysLeft < 0 }">
              · {{ daysLeftText }}
            </span>
          </template>
          <template v-else>{{ t('goals.timeline.noTargetDate') }}</template>
        </p>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.tl { position: relative; display: grid; gap: var(--space-5); padding: var(--space-2) 0 var(--space-2) 4px; }
.tl::before { content: ''; position: absolute; left: 17px; top: 18px; bottom: 18px; width: 2px; background: var(--border); }
.node { position: relative; display: grid; grid-template-columns: 28px 1fr; gap: var(--space-3); align-items: start; }
.pin {
  position: relative; z-index: 1; display: grid; place-items: center; width: 28px; height: 28px;
  border: 2px solid var(--border-strong); border-radius: 50%; background: var(--surface); color: var(--text-3);
}
.pin svg { width: 13px; height: 13px; }
.node.done .pin { border-color: var(--c); background: var(--c); color: #fff; }
.node.current .pin { border-color: var(--c); box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 22%, transparent); }
.node.end .pin { color: var(--c); border-color: var(--c); }
.node.end.done .pin { color: #fff; }
.content { min-width: 0; padding-top: 3px; }
.n-title { display: flex; align-items: center; gap: 8px; font-weight: var(--weight-semibold); }
.node.next .n-title { color: var(--text-2); }
.badge { padding: 0 7px; border-radius: var(--radius-full); background: color-mix(in srgb, var(--c) 22%, var(--surface)); font-size: var(--text-xs); line-height: 18px; }
html:lang(km) .tl .badge { line-height: 22px; }
.n-date { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: var(--text-xs); color: var(--text-3); }
.late { color: var(--overdue); font-weight: var(--weight-semibold); }
.tasks { display: grid; gap: 2px; margin-top: var(--space-2); }
.t-row { display: flex; gap: var(--space-3); width: 100%; padding: 4px 8px; border: 0; border-radius: var(--radius-sm); background: none; text-align: left; font-size: var(--text-sm); color: var(--text); }
.t-row:hover { background: var(--surface-hover); }
.t-date { min-width: 64px; flex-shrink: 0; color: var(--text-3); font-variant-numeric: tabular-nums; }
.t-title { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.t-row.done .t-title { color: var(--text-3); text-decoration: line-through; }
.t-row.late .t-date { color: var(--overdue); }
.t-more { padding: 2px 8px; font-size: var(--text-xs); color: var(--text-3); }
</style>
