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

/** Goals dashboard: summary, status filter and one card per goal. */
const goals = useGoalStore()
const ui = useUiStore()
const router = useRouter()

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'paused', label: 'Paused' },
  { value: 'archived', label: 'Archived' },
]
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
        title: 'Remove sample goals?',
        message: `This deletes the ${sampleCount.value} sample goals with their milestones and tasks. Your own goals and tasks are not touched.`,
        confirmLabel: 'Remove',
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
        <dl v-if="goals.goals.length" class="ledger summary" aria-label="Goals overview">
          <div><dt>Goals</dt><dd>{{ summary.total }}</dd></div>
          <div><dt>Active</dt><dd>{{ summary.active }}</dd></div>
          <div><dt>Completed</dt><dd>{{ summary.completed }}</dd></div>
          <div :class="{ warn: summary.overdue }"><dt>Overdue</dt><dd>{{ summary.overdue }}</dd></div>
          <div><dt>Progress</dt><dd>{{ summary.percent }}<small>%</small></dd></div>
        </dl>
        <button v-if="isDev && sampleCount" type="button" class="btn btn-secondary" @click="removeSamples">Remove sample goals (dev only)</button>
        <button type="button" class="btn btn-primary new" @click="dialogOpen = true"><Plus />New goal</button>
      </header>

      <template v-if="goals.goals.length">
        <div class="filters">
          <Segmented :model-value="filter" :options="FILTERS" label="Show goals" @update:model-value="setFilter" />
        </div>
        <div v-if="shown.length" class="grid">
          <GoalCard v-for="g in shown" :key="g.id" :goal="g" />
        </div>
        <EmptyState v-else mood="curious" title="No goals here" :text="`You have no ${filter === 'all' ? '' : filter + ' '}goals right now.`" />
      </template>

      <EmptyState v-else mood="happy" title="Turn a big goal into small steps" text="Create a goal, split it into milestones, then add small tasks with dates. They show up in Today and on your calendar, and progress updates by itself.">
        <ol class="how">
          <li><strong>1.</strong> Name your goal — e.g. “Learn Odoo 19”.</li>
          <li><strong>2.</strong> Add milestones — the big stages.</li>
          <li><strong>3.</strong> Add tasks to each milestone and give them dates.</li>
        </ol>
        <button type="button" class="btn btn-primary" @click="dialogOpen = true"><Plus />Create your first goal</button>
        <button v-if="isDev" type="button" class="btn btn-secondary sample" @click="loadSamples">Load sample goals (dev only)</button>
      </EmptyState>
    </div>
    <GoalDialog :open="dialogOpen" @close="dialogOpen = false" @saved="onSaved" />
  </div>
</template>

<style scoped>
.goals { display: grid; gap: var(--space-4); }
.head { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.summary { flex: 1; min-width: 0; grid-template-columns: repeat(5, 1fr); }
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
