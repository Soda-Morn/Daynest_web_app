<script setup>
import { computed } from 'vue'
import GroupedTaskList from '@/components/task/GroupedTaskList.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useTaskStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import { useStats } from '@/composables/useStats'
import { relativeDayLabel, toKey } from '@/utils/date'
import { occurrenceInstance, oneOffInstance } from '@/utils/task'
import { t as tr } from '@/i18n'

/** Completed tasks (and recurring occurrences), newest first, grouped by day. */
const store = useTaskStore()
const ui = useUiStore()
const stats = useStats()

const completed = computed(() => {
  const out = []
  for (const t of store.byId.values()) {
    if (!t.recurrence) {
      if (t.status === 'completed') out.push(oneOffInstance(t))
      continue
    }
    for (const [d, o] of Object.entries(t.overrides)) if (o.status === 'completed' && !o.deleted) out.push(occurrenceInstance(t, d))
  }
  return out.sort((a, b) => ((b.completedAt ?? '') > (a.completedAt ?? '') ? 1 : -1))
})

const groups = computed(() => {
  const map = new Map()
  for (const i of completed.value) {
    const k = i.completedAt ? toKey(new Date(i.completedAt)) : 'unknown'
    const arr = map.get(k) ?? []
    arr.push(i)
    map.set(k, arr)
  }
  return [...map].map(([k, items]) => ({
    id: k,
    label: k === 'unknown' ? tr('common.date.earlier') : relativeDayLabel(k, ui.today),
    items,
  }))
})
</script>

<template>
  <div class="page">
    <div class="page-inner">
      <dl class="ledger summary" :aria-label="tr('pages.completed.summaryLabel')">
        <div><dt>{{ tr('common.date.thisWeek') }}</dt><dd>{{ stats.week.value.total }}</dd></div>
        <div><dt>{{ tr('pages.completed.thisMonth') }}</dt><dd>{{ stats.month.value.total }}</dd></div>
        <div><dt>{{ tr('pages.completed.dayStreak') }}</dt><dd>{{ stats.streak.value }}</dd></div>
        <div><dt>{{ tr('pages.completed.allTime') }}</dt><dd>{{ completed.length }}</dd></div>
      </dl>
      <GroupedTaskList :groups="groups" />
      <EmptyState v-if="!completed.length" mood="look" :title="tr('pages.completed.empty.title')" :text="tr('pages.completed.empty.text')" />
    </div>
  </div>
</template>

<style scoped>
.summary { margin-bottom: var(--space-6); }
.summary > div { min-width: 0; }
.summary dt { overflow-wrap: anywhere; }
</style>
