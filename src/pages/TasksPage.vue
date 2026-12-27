<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FilterBar from '@/components/task/FilterBar.vue'
import GroupedTaskList from '@/components/task/GroupedTaskList.vue'
import InlineAdd from '@/components/task/InlineAdd.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useTaskStore } from '@/stores/tasks'
import { useCollectionsStore } from '@/stores/collections'
import { useGoalStore } from '@/stores/goals'
import { useUiStore } from '@/stores/ui'
import { t } from '@/i18n'
import { emptyFilter, makePredicate } from '@/utils/filters'
import { compareByDate, compareInstances } from '@/utils/task'

/** My Tasks: every task, grouped by list. `?list=<id>` narrows to one list. */
const route = useRoute()
const router = useRouter()
const store = useTaskStore()
const collections = useCollectionsStore()
const goals = useGoalStore()
const ui = useUiStore()

const listId = computed(() => (typeof route.query.list === 'string' ? route.query.list : null))
const activeList = computed(() => (listId.value ? collections.listById.get(listId.value) : undefined))

/** Quick filter when the URL has none: My Tasks opens on Today. */
const DEFAULT_QUICK = 'today'
const filter = ref({ ...emptyFilter(), quick: route.query.filter || DEFAULT_QUICK })
watch(
  () => route.query.filter,
  (f) => (filter.value = { ...filter.value, quick: f || DEFAULT_QUICK }),
)
watch(
  () => filter.value.quick,
  (q) => {
    if ((route.query.filter ?? DEFAULT_QUICK) !== q) router.replace({ query: { ...route.query, filter: q === DEFAULT_QUICK ? undefined : q } })
  },
)

const names = {
  calendar: (id) => collections.calendarById.get(id)?.name ?? '',
  list: (id) => (id ? (collections.listById.get(id)?.name ?? '') : ''),
  goal: (id) => goals.goalById.get(id)?.title ?? '',
}

const matched = computed(() => {
  const f = { ...filter.value, listIds: listId.value ? [listId.value] : filter.value.listIds }
  const pred = makePredicate(f, ui.today, names)
  const all = store.listInstances(ui.today)
  // "All" hides finished tasks; the Completed filter shows them.
  return all.filter((i) => (f.quick === 'all' ? i.status !== 'completed' && i.status !== 'cancelled' : true) && pred(i))
})

const groups = computed(() => {
  const sort = (a, b) => (a.startDate || b.startDate ? compareByDate(a, b) : compareInstances(a, b))
  if (listId.value) return [{ id: 'list', label: '', items: [...matched.value].sort(sort) }]
  const byList = new Map()
  for (const i of matched.value) {
    const k = i.task.listId && collections.listById.has(i.task.listId) ? i.task.listId : ''
    const arr = byList.get(k) ?? []
    arr.push(i)
    byList.set(k, arr)
  }
  const out = collections.sortedLists.map((l) => ({ id: l.id, label: l.name, items: (byList.get(l.id) ?? []).sort(sort) }))
  out.push({ id: 'none', label: t('pages.tasks.noList'), items: (byList.get('') ?? []).sort(sort) })
  return out
})

const addDefaults = computed(() => ({ listId: listId.value }))
</script>

<template>
  <div class="page">
    <div class="page-inner">
      <header class="ph">
        <h1 v-if="activeList" class="pt"><span class="dot" :style="{ '--c': activeList.color }" />{{ activeList.name }}</h1>
        <p class="sub">{{ t('common.count.tasks', { count: matched.length }) }}</p>
      </header>
      <FilterBar v-model="filter" :hide-lists="!!listId" class="fb" />
      <InlineAdd :defaults="addDefaults" :placeholder="activeList ? t('pages.tasks.addTo', { name: activeList.name }) : t('pages.tasks.addTask')" class="ia" />
      <GroupedTaskList :groups="groups" :show-list="false" />
      <EmptyState v-if="!matched.length" mood="sleepy" :title="t('pages.tasks.empty.title')" :text="t('pages.tasks.empty.text')" />
    </div>
  </div>
</template>

<style scoped>
.ph { display: flex; align-items: baseline; gap: var(--space-3); margin-bottom: var(--space-3); }
.pt { display: flex; align-items: center; gap: 10px; font-size: var(--text-2xl); font-weight: var(--weight-bold); }
.pt .dot { width: 12px; height: 12px; }
.sub { color: var(--text-3); font-size: var(--text-sm); }
.fb { margin-bottom: var(--space-4); }
.ia { margin-bottom: var(--space-5); }
</style>
