<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import GoalCard from '@/components/goal/GoalCard.vue'
import GoalDialog from '@/components/goal/GoalDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Segmented from '@/components/ui/Segmented.vue'
import { useGoalStore } from '@/stores/goals'
import { useUiStore } from '@/stores/ui'
import { goalMatches, isGoalOverdue } from '@/utils/goals'
import { confirmDialog } from '@/composables/useDialogs'
import { t } from '@/i18n'

/** Goals dashboard: summary, status filter and one card per goal. */
const goals = useGoalStore()
const ui = useUiStore()
const router = useRouter()

const FILTERS = computed(() => [
  { value: 'all', label: t('goals.dashboard.all') },
  ...['active', 'completed', 'paused', 'archived'].map((value) => ({ value, label: t(`goals.status.${value}`) })),
])
const FILTER_KEY = 'daynest:goals-filter'
const read = () => {
  try {
    return localStorage.getItem(FILTER_KEY) || 'all'
  } catch {
    return 'all'
  }
}
const filter = ref(read())
function setFilter(v) {
  filter.value = v
  try {
    localStorage.setItem(FILTER_KEY, v)
  } catch {
    /* not remembered in private mode */
  }
}

const shown = computed(() => goals.sortedGoals.filter((g) => goalMatches(g, filter.value)))

const summary = computed(() => {
  const live = goals.goals.filter((g) => g.status !== 'archived')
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
    total: goals.goals.length,
    active: live.filter((g) => g.status === 'active').length,
    completed: live.filter((g) => g.status === 'completed').length,
    overdue,
    // Overall progress: all goal tasks together (archived goals excluded).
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
      <header class="head">
        <dl v-if="goals.goals.length" class="ledger summary" :aria-label="t('goals.dashboard.overview')">
          <div><dt>{{ t('goals.dashboard.goals') }}</dt><dd>{{ summary.total }}</dd></div>
          <div><dt>{{ t('goals.dashboard.active') }}</dt><dd>{{ summary.active }}</dd></div>
          <div><dt>{{ t('goals.dashboard.completed') }}</dt><dd>{{ summary.completed }}</dd></div>
          <div :class="{ warn: summary.overdue }"><dt>{{ t('goals.dashboard.overdue') }}</dt><dd>{{ summary.overdue }}</dd></div>
          <div><dt>{{ t('goals.dashboard.progress') }}</dt><dd>{{ summary.percent }}<small>%</small></dd></div>
        </dl>
        <button v-if="isDev && sampleCount" type="button" class="btn btn-secondary" @click="removeSamples">{{ t('goals.dashboard.removeSamples') }}</button>
        <button type="button" class="btn btn-primary new" @click="dialogOpen = true"><Plus />{{ t('goals.dashboard.newGoal') }}</button>
      </header>

      <template v-if="goals.goals.length">
        <div class="filters">
          <Segmented :model-value="filter" :options="FILTERS" :label="t('goals.dashboard.showGoals')" @update:model-value="setFilter" />
        </div>
        <div v-if="shown.length" class="grid">
          <GoalCard v-for="g in shown" :key="g.id" :goal="g" />
        </div>
        <EmptyState v-else mood="curious" :title="t('goals.dashboard.noneHereTitle')" :text="t(`goals.dashboard.noneHereText.${filter}`)" />
      </template>

      <EmptyState v-else mood="happy" :title="t('goals.dashboard.emptyTitle')" :text="t('goals.dashboard.emptyText')">
        <ol class="how">
          <li><strong>1.</strong> {{ t('goals.dashboard.step1') }}</li>
          <li><strong>2.</strong> {{ t('goals.dashboard.step2') }}</li>
          <li><strong>3.</strong> {{ t('goals.dashboard.step3') }}</li>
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
.head { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.summary { flex: 1; min-width: 0; grid-template-columns: repeat(5, 1fr); }
.summary > div { min-width: 0; }
.summary dt { overflow-wrap: anywhere; }
.summary small { font-size: var(--text-sm); color: var(--text-3); }
.new { margin-left: auto; }
.filters { overflow-x: auto; scrollbar-width: none; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-3); }
.sample { margin-top: var(--space-2); }
.how { display: grid; gap: 4px; margin: var(--space-3) 0; text-align: left; font-size: var(--text-sm); color: var(--text-2); }
@media (max-width: 640px) {
  .summary { display: grid; grid-template-columns: repeat(3, 1fr); width: 100%; }
  .summary > div:nth-child(4) { border-left: 0; }
  .summary > div:nth-child(n + 4) { border-top: 1px solid var(--border); }
  .new { width: 100%; justify-content: center; margin-left: 0; }
  .grid { grid-template-columns: 1fr; }
}
</style>
