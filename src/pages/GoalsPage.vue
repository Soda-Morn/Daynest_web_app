<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { CircleAlert, Plus } from 'lucide-vue-next'
import GoalCard from '@/components/goal/GoalCard.vue'
import GoalDialog from '@/components/goal/GoalDialog.vue'
import GoalRing from '@/components/goal/GoalRing.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Segmented from '@/components/ui/Segmented.vue'
import { useGoalStore } from '@/stores/goals'
import { useTaskStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import { goalMatches, isGoalOverdue, pickNextTask } from '@/utils/goals'
import { confirmDialog } from '@/composables/useDialogs'
import { t } from '@/i18n'

/** Goals dashboard: one friendly summary, three filters and a card per goal. */
const goals = useGoalStore()
const store = useTaskStore()
const ui = useUiStore()
const router = useRouter()

const hasArchived = computed(() => goals.goals.some((g) => g.status === 'archived'))
const FILTERS = computed(() => [
  { value: 'progress', label: t('goals.dashboard.filters.progress') },
  { value: 'reached', label: t('goals.dashboard.filters.reached') },
  ...(hasArchived.value ? [{ value: 'archived', label: t('goals.status.archived') }] : []),
])
const FILTER_KEY = 'daynest:goals-filter'
const read = () => {
  try {
    const v = localStorage.getItem(FILTER_KEY)
    return v === 'reached' || v === 'archived' ? v : 'progress'
  } catch {
    return 'progress'
  }
}
const stored = ref(read())
// The Archived tab disappears when nothing is archived any more.
const filter = computed(() => (stored.value === 'archived' && !hasArchived.value ? 'progress' : stored.value))
function setFilter(v) {
  stored.value = v
  try {
    localStorage.setItem(FILTER_KEY, v)
  } catch {
    /* not remembered in private mode */
  }
}

/** In progress: soonest target date first, paused goals last. */
const shown = computed(() => {
  const list = goals.sortedGoals.filter((g) => goalMatches(g, filter.value))
  if (filter.value !== 'progress') return list
  const rank = (g) => (g.status === 'paused' ? 1 : 0)
  const date = (g) => g.targetDate ?? '9999-12-31'
  return [...list].sort((a, b) => rank(a) - rank(b) || (date(a) < date(b) ? -1 : date(a) > date(b) ? 1 : 0))
})

/** Next open task per goal, from one pass over the task list. */
const nextByGoal = computed(() => {
  const byGoal = new Map()
  for (const i of store.listInstances(ui.today)) {
    if (!i.task.goalId) continue
    const arr = byGoal.get(i.task.goalId) ?? []
    arr.push(i)
    byGoal.set(i.task.goalId, arr)
  }
  const out = new Map()
  for (const [id, arr] of byGoal) out.set(id, pickNextTask(arr))
  return out
})

const summary = computed(() => {
  const live = goals.goals.filter((g) => g.status === 'active' || g.status === 'paused')
  let done = 0
  let total = 0
  let overdue = 0
  for (const g of live) {
    const p = goals.goalProgress(g.id)
    done += p.done
    total += p.total
    if (isGoalOverdue(g, p, ui.today)) overdue++
  }
  return {
    inProgress: live.length,
    reached: goals.goals.filter((g) => g.status === 'completed').length,
    overdue,
    // Overall progress of the goals in progress, over all their tasks.
    percent: total ? Math.round((done / total) * 100) : 0,
  }
})

/* Development only: one click to fill the planner with realistic sample goals. */
const isDev = import.meta.env.DEV
// The ternaries on import.meta.env.DEV let production builds drop the sample code entirely.
const loadSamples = import.meta.env.DEV
  ? async () => {
      const { seedSampleGoals } = await import('@/dev/sampleGoals')
      seedSampleGoals()
    }
  : () => {}
const sampleTitles = ref(null)
if (import.meta.env.DEV) void import('@/dev/sampleGoals').then((m) => (sampleTitles.value = m.SAMPLE_TITLES))
const sampleCount = computed(() => (sampleTitles.value ? goals.goals.filter((g) => sampleTitles.value.has(g.title)).length : 0))
const removeSamples = import.meta.env.DEV
  ? async () => {
      const ok = await confirmDialog({
        title: t('goals.dashboard.removeSamplesTitle'),
        message: t('goals.dashboard.removeSamplesMessage', { count: sampleCount.value }),
        confirmLabel: t('common.actions.remove'),
        danger: true,
      })
      if (!ok) return
      const { clearSampleGoals } = await import('@/dev/sampleGoals')
      clearSampleGoals()
    }
  : () => {}

const dialogOpen = ref(false)
function onSaved(goal, isNew) {
  if (isNew && goal) void router.push(`/goals/${goal.id}`)
}
</script>

<template>
  <div class="page">
    <div class="page-inner goals">
      <header v-if="goals.goals.length" class="card hero">
        <GoalRing :percent="summary.percent" :size="72" :stroke="7" show-percent :label="t('goals.dashboard.overview')" />
        <div class="hero-text">
          <h2 class="hero-title">{{ t('goals.dashboard.greeting') }}</h2>
          <p class="hero-sub">
            <span>{{ t('goals.dashboard.inProgressCount', { count: summary.inProgress }) }}</span>
            <span v-if="summary.reached">· {{ t('goals.dashboard.reachedCount', { count: summary.reached }) }}</span>
          </p>
          <p v-if="summary.overdue" class="warn"><CircleAlert aria-hidden="true" />{{ t('goals.dashboard.overdueCount', { count: summary.overdue }) }}</p>
        </div>
        <div class="hero-actions">
          <button v-if="isDev && sampleCount" type="button" class="btn btn-secondary btn-sm" @click="removeSamples">{{ t('goals.dashboard.removeSamples') }}</button>
          <button type="button" class="btn btn-primary new" @click="dialogOpen = true"><Plus />{{ t('goals.dashboard.newGoal') }}</button>
        </div>
      </header>

      <template v-if="goals.goals.length">
        <div class="filters">
          <Segmented :model-value="filter" :options="FILTERS" :label="t('goals.dashboard.showGoals')" @update:model-value="setFilter" />
        </div>
        <div v-if="shown.length || filter === 'progress'" class="grid">
          <GoalCard v-for="g in shown" :key="g.id" :goal="g" :next="nextByGoal.get(g.id) ?? null" />
          <button v-if="filter === 'progress'" type="button" class="add-tile" @click="dialogOpen = true">
            <span class="add-ic"><Plus /></span>{{ t('goals.dashboard.newGoal') }}
          </button>
        </div>
        <EmptyState v-else mood="curious" :title="t('goals.dashboard.noneHereTitle')" :text="t(`goals.dashboard.noneHereText.${filter === 'reached' ? 'completed' : filter}`)" />
      </template>

      <EmptyState v-else mood="happy" :title="t('goals.dashboard.emptyTitle')" :text="t('goals.dashboard.emptyText')">
        <ol class="how">
          <li><span class="n">1</span>{{ t('goals.dashboard.step1') }}</li>
          <li><span class="n">2</span>{{ t('goals.dashboard.step2') }}</li>
          <li><span class="n">3</span>{{ t('goals.dashboard.step3') }}</li>
        </ol>
        <button type="button" class="btn btn-primary" @click="dialogOpen = true"><Plus />{{ t('goals.dashboard.createFirst') }}</button>
        <button v-if="isDev" type="button" class="btn btn-secondary sample" @click="loadSamples">{{ t('goals.dashboard.loadSamples') }}</button>
      </EmptyState>
    </div>
    <GoalDialog :open="dialogOpen" @close="dialogOpen = false" @saved="onSaved" />
  </div>
</template>

<style scoped>
.goals { display: grid; gap: var(--space-4); }
.hero {
  display: flex; align-items: center; gap: var(--space-4); padding: var(--space-4) var(--space-5);
  background: linear-gradient(120deg, var(--primary-soft) 0%, var(--surface) 70%);
}
.hero-text { flex: 1; min-width: 0; display: grid; gap: 2px; }
.hero-title { font-size: var(--text-lg); font-weight: var(--weight-bold); letter-spacing: -0.01em; }
html:lang(km) .hero-title { line-height: 1.6; }
.hero-sub { display: flex; flex-wrap: wrap; gap: 0 6px; font-size: var(--text-sm); color: var(--text-2); }
.warn {
  display: inline-flex; align-items: center; gap: 5px; justify-self: start; margin-top: 4px; padding: 2px 10px; border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--overdue) 14%, var(--surface)); color: var(--overdue); font-size: var(--text-xs); font-weight: var(--weight-semibold);
}
.warn svg { width: 13px; height: 13px; }
.hero-actions { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; justify-content: flex-end; }
.filters { overflow-x: auto; scrollbar-width: none; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: var(--space-3); }
.add-tile {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-2); min-height: 150px;
  border: 2px dashed var(--border-strong); border-radius: var(--radius-lg); background: transparent; color: var(--text-3); font-weight: var(--weight-semibold);
  transition: border-color var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
}
.add-tile:hover { border-color: var(--primary); color: var(--primary-text); background: var(--primary-soft); }
.add-ic { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: var(--surface-sunken); }
.add-tile:hover .add-ic { background: var(--surface); }
.add-ic svg { width: 20px; height: 20px; }
.sample { margin-top: var(--space-2); }
.how { display: grid; gap: 8px; margin: var(--space-3) 0; text-align: left; font-size: var(--text-sm); color: var(--text-2); }
.how li { display: flex; align-items: center; gap: 10px; }
.n {
  display: grid; place-items: center; width: 22px; height: 22px; flex-shrink: 0; border-radius: 50%;
  background: var(--primary-soft); color: var(--primary-text); font-size: var(--text-xs); font-weight: var(--weight-bold);
}
@media (max-width: 640px) {
  .hero { flex-wrap: wrap; padding: var(--space-4); }
  .hero-actions { width: 100%; }
  .new { flex: 1; justify-content: center; }
  .grid { grid-template-columns: 1fr; }
  .add-tile { min-height: 64px; flex-direction: row; }
}
</style>
