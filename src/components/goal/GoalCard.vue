<script setup>
import { computed } from 'vue'
import { CalendarDays, CircleAlert } from 'lucide-vue-next'
import GoalIcon from './GoalIcon.vue'
import ProgressBar from './ProgressBar.vue'
import PriorityFlag from '@/components/task/PriorityFlag.vue'
import { useGoalStore } from '@/stores/goals'
import { useUiStore } from '@/stores/ui'
import { goalStatusLabel, isGoalOverdue } from '@/utils/goals'
import { formatDate } from '@/utils/date'
import { t } from '@/i18n'

/** One goal on the dashboard. The whole card opens the goal. */
const props = defineProps({ goal: { type: Object, required: true } })
const goals = useGoalStore()
const ui = useUiStore()

const p = computed(() => goals.goalProgress(props.goal.id))
const overdue = computed(() => isGoalOverdue(props.goal, p.value, ui.today))
const statusLabel = computed(() => goalStatusLabel(props.goal.status))
const fmt = (d) => formatDate(d, { month: 'short', day: 'numeric', year: d.slice(0, 4) !== ui.today.slice(0, 4) ? 'numeric' : undefined })
const dates = computed(() => {
  const { startDate: s, targetDate: e } = props.goal
  if (s && e) return t('goals.card.range', { start: fmt(s), end: fmt(e) })
  if (e) return t('goals.card.target', { date: fmt(e) })
  if (s) return t('goals.card.started', { date: fmt(s) })
  return ''
})
</script>

<template>
  <RouterLink :to="`/goals/${goal.id}`" class="card goal-card" :class="`s-${goal.status}`" :style="{ '--c': goal.color || 'var(--primary)' }">
    <div class="top">
      <GoalIcon :icon="goal.icon" :color="goal.color" :size="40" />
      <div class="head">
        <h3 class="title">{{ goal.title }}</h3>
        <p class="sub">
          <span v-if="goal.category" class="cat">{{ goal.category }}</span>
          <span class="status" :class="`st-${goal.status}`">{{ statusLabel }}</span>
          <PriorityFlag v-if="goal.priority === 'high' || goal.priority === 'urgent'" :priority="goal.priority" />
        </p>
      </div>
      <span class="pct">{{ p.percent }}<small>%</small></span>
    </div>
    <p v-if="goal.description" class="desc">{{ goal.description }}</p>
    <ProgressBar :percent="p.percent" :color="goal.color" :label="t('goals.progress.named', { title: goal.title, percent: p.percent })" />
    <div class="foot">
      <span>{{ t('goals.progress.tasks', { done: p.done, total: p.total }) }}</span>
      <span v-if="dates" class="dates" :class="{ late: overdue }">
        <CircleAlert v-if="overdue" :aria-label="t('goals.card.overdue')" /><CalendarDays v-else aria-hidden="true" />{{ dates }}
      </span>
    </div>
  </RouterLink>
</template>

<style scoped>
.goal-card {
  position: relative;
  display: grid;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-4) var(--space-3);
  overflow: hidden;
  color: inherit;
  transition: box-shadow var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
}
.goal-card::before { content: ''; position: absolute; inset: 0 0 auto; height: 4px; background: var(--c); }
.goal-card:hover { box-shadow: var(--shadow); transform: translateY(-1px); }
.goal-card.s-archived, .goal-card.s-paused { opacity: 0.78; }
.top { display: flex; align-items: flex-start; gap: var(--space-3); min-width: 0; }
.head { flex: 1; min-width: 0; display: grid; gap: 2px; }
.title { font-size: var(--text-md); font-weight: var(--weight-semibold); line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
html:lang(km) .goal-card .title { line-height: 1.55; }
.sub { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: var(--text-xs); color: var(--text-3); }
.status { padding: 1px 7px; border-radius: var(--radius-full); background: var(--surface-sunken); font-weight: var(--weight-semibold); }
.st-active { background: var(--primary-soft); color: var(--primary-text); }
.st-completed { background: color-mix(in srgb, var(--success) 22%, var(--surface)); color: var(--success-text); }
html:lang(km) .goal-card .status { line-height: 1.6; }
.pct { font-size: var(--text-xl); font-weight: var(--weight-bold); font-variant-numeric: tabular-nums; line-height: 1; }
.pct small { font-size: var(--text-xs); color: var(--text-3); font-weight: var(--weight-semibold); }
.desc { font-size: var(--text-sm); color: var(--text-2); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.foot { display: flex; justify-content: space-between; gap: var(--space-2); flex-wrap: wrap; font-size: var(--text-xs); color: var(--text-3); font-variant-numeric: tabular-nums; }
.dates { display: inline-flex; align-items: center; gap: 4px; }
.dates svg { width: 13px; height: 13px; }
.dates.late { color: var(--overdue); font-weight: var(--weight-semibold); }
@media (prefers-reduced-motion: reduce) { .goal-card:hover { transform: none; } }
</style>
