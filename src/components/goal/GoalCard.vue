<script setup>
import { computed } from 'vue'
import { CalendarDays, CircleAlert, PartyPopper } from 'lucide-vue-next'
import GoalRing from './GoalRing.vue'
import TaskCheck from '@/components/ui/TaskCheck.vue'
import { useGoalStore } from '@/stores/goals'
import { useUiStore } from '@/stores/ui'
import { useTaskActions } from '@/composables/useTaskActions'
import { goalStatusLabel, isGoalOverdue } from '@/utils/goals'
import { diffDays } from '@/utils/date'
import { t } from '@/i18n'

/**
 * One goal on the dashboard: progress ring, title, time left and the next
 * task (tick it off right here). The title link covers the whole card.
 */
const props = defineProps({
  goal: { type: Object, required: true },
  /** The goal's next open task instance, if any. */
  next: { type: Object, default: null },
})
const goals = useGoalStore()
const ui = useUiStore()
const actions = useTaskActions()

const p = computed(() => goals.goalProgress(props.goal.id))
const overdue = computed(() => isGoalOverdue(props.goal, p.value, ui.today))
const reached = computed(() => props.goal.status === 'completed' || (p.value.total > 0 && p.value.complete))
const when = computed(() => {
  if (props.goal.status === 'completed' || !props.goal.targetDate) return ''
  const n = diffDays(ui.today, props.goal.targetDate)
  return n < 0 ? t('goals.detail.daysOverdue', { n: -n, count: -n }) : t('goals.detail.daysLeft', { n, count: n })
})
</script>

<template>
  <article class="card goal-card" :class="[`s-${goal.status}`, { reached }]" :style="{ '--c': goal.color || 'var(--primary)' }">
    <div class="top">
      <GoalRing :percent="p.percent" :color="goal.color" :icon="goal.icon" :size="56" :label="t('goals.progress.named', { title: goal.title, percent: p.percent })" />
      <div class="head">
        <h3 class="title"><RouterLink :to="`/goals/${goal.id}`" class="stretch">{{ goal.title }}</RouterLink></h3>
        <p class="meta">
          <strong class="pct">{{ p.percent }}%</strong>
          <span v-if="p.total">{{ t('goals.progress.tasks', { done: p.done, total: p.total }) }}</span>
          <span v-if="goal.status === 'paused' || goal.status === 'archived'" class="status">{{ goalStatusLabel(goal.status) }}</span>
        </p>
      </div>
    </div>

    <div class="foot">
      <div v-if="next && goal.status !== 'completed'" class="next">
        <TaskCheck size="sm" :checked="false" :priority="next.priority" :label="t('nav.completeTask', { title: next.title })" class="lift" @toggle="actions.toggleComplete(next)" />
        <span class="next-text"><span class="next-lbl">{{ t('goals.card.next') }}</span>{{ next.title }}</span>
      </div>
      <p v-else-if="reached" class="next done"><PartyPopper aria-hidden="true" />{{ t('goals.card.allDone') }}</p>
      <p v-else class="next muted">{{ t('goals.card.noSteps') }}</p>
      <span v-if="when" class="when" :class="{ late: overdue }">
        <CircleAlert v-if="overdue" aria-hidden="true" /><CalendarDays v-else aria-hidden="true" />{{ when }}
      </span>
    </div>
  </article>
</template>

<style scoped>
.goal-card {
  position: relative;
  display: grid;
  gap: var(--space-3);
  padding: var(--space-4);
  background: linear-gradient(160deg, color-mix(in srgb, var(--c) 9%, var(--surface)) 0%, var(--surface) 55%);
  transition: box-shadow var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease);
}
.goal-card:hover { box-shadow: var(--shadow); transform: translateY(-2px); border-color: color-mix(in srgb, var(--c) 40%, var(--border)); }
.goal-card:focus-within { border-color: var(--c); }
.goal-card.s-archived, .goal-card.s-paused { opacity: 0.75; }
.top { display: flex; align-items: center; gap: var(--space-3); min-width: 0; }
.head { flex: 1; min-width: 0; display: grid; gap: 4px; }
.title { font-size: var(--text-md); font-weight: var(--weight-semibold); line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
html:lang(km) .goal-card .title { line-height: 1.55; }
.stretch { color: inherit; outline: none; }
/* The title link covers the card; the checkbox sits above it. */
.stretch::after { content: ''; position: absolute; inset: 0; border-radius: inherit; }
.lift { position: relative; z-index: 1; }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; font-size: var(--text-xs); color: var(--text-3); font-variant-numeric: tabular-nums; }
.pct { color: color-mix(in srgb, var(--c), var(--chip-ink) var(--chip-ink-mix)); font-weight: var(--weight-bold); }
.status { padding: 1px 7px; border-radius: var(--radius-full); background: var(--surface-sunken); font-weight: var(--weight-semibold); }
.foot { display: grid; gap: var(--space-2); padding-top: var(--space-3); border-top: 1px dashed var(--border); }
.next { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: var(--text-sm); }
.next-text { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.next-lbl { margin-right: 6px; font-size: var(--text-xs); font-weight: var(--weight-semibold); color: var(--text-3); text-transform: uppercase; letter-spacing: 0.04em; }
.next.done { color: var(--success-text); font-weight: var(--weight-medium); }
.next.done svg { width: 16px; height: 16px; }
.next.muted { color: var(--text-3); }
.when { display: inline-flex; align-items: center; gap: 4px; font-size: var(--text-xs); color: var(--text-3); }
.when svg { width: 13px; height: 13px; }
.when.late { color: var(--overdue); font-weight: var(--weight-semibold); }
@media (prefers-reduced-motion: reduce) { .goal-card:hover { transform: none; } }
</style>
