<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import TaskItem from './TaskItem.vue'
import Pagination from '@/components/ui/Pagination.vue'
import { useIsMobile } from '@/composables/useMediaQuery'

/**
 * Renders grouped tasks as one flat, paginated list: 15 tasks per page on a
 * computer, 8 on a phone. Group headers repeat on each page they appear on and
 * always show the group's full count.
 */
const props = defineProps({
  groups: { type: Array, required: true },
  showDate: { type: Boolean, default: true },
  showList: { type: Boolean, default: true },
  showGoal: { type: Boolean, default: true },
  /** Change it (e.g. when filters change) to go back to page 1. */
  resetKey: { type: [String, Number], default: '' },
})

const isMobile = useIsMobile()
const pageSize = computed(() => (isMobile.value ? 8 : 15))
const page = ref(1)

const items = computed(() => {
  const out = []
  for (const g of props.groups) for (const inst of g.items) out.push({ g, inst })
  return out
})
const pageCount = computed(() => Math.max(1, Math.ceil(items.value.length / pageSize.value)))

const rows = computed(() => {
  const out = []
  let last = null
  for (const { g, inst } of items.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value)) {
    if (g !== last && g.label) out.push({ kind: 'head', key: 'g:' + g.id, label: g.label, count: g.count ?? g.items.length, tone: g.tone ?? 'default' })
    last = g
    out.push({ kind: 'item', key: g.id + ':' + inst.key, inst })
  }
  return out
})

// Back to page 1 for a new list, filter, search, page size or reset key; stay in range when tasks disappear.
const route = useRoute()
watch([() => route.fullPath, pageSize, () => props.resetKey], () => (page.value = 1))
watch(pageCount, (n) => {
  if (page.value > n) page.value = n
})

// Bring the top of the list back into view after changing page.
const root = ref(null)
watch(page, async () => {
  await nextTick()
  if (root.value && root.value.getBoundingClientRect().top < 0) root.value.scrollIntoView({ block: 'start' })
})
</script>

<template>
  <div ref="root" class="glist">
    <template v-for="r in rows" :key="r.key">
      <h3 v-if="r.kind === 'head'" class="g-head" :class="r.tone">
        {{ r.label }}<span class="g-count">{{ r.count }}</span>
      </h3>
      <TaskItem v-else :inst="r.inst" :show-date="showDate" :show-list="showList" :show-goal="showGoal" />
    </template>
    <Pagination v-model="page" :page-count="pageCount" />
  </div>
</template>

<style scoped>
.glist { display: grid; scroll-margin-top: var(--space-4); }
.g-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: var(--space-5) 0 var(--space-1);
  padding: 0 var(--space-1);
  font-size: var(--text-md);
  font-weight: var(--weight-semibold);
}
.g-head:first-child { margin-top: 0; }
.g-head.late { color: var(--overdue); }
.g-count { font-size: var(--text-sm); color: var(--text-3); font-weight: var(--weight-semibold); }
</style>
