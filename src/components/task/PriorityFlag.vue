<script setup>
import { Flag } from 'lucide-vue-next'

defineProps({
  priority: { type: String, required: true },
  showLabel: { type: Boolean },
})
import { priorityLabel } from '@/i18n/labels'
import { t } from '@/i18n'
</script>

<template>
  <span class="flag" :class="`p-${priority}`" :title="t('common.priority.flagTitle', { level: priorityLabel(priority) })">
    <Flag :fill="priority === 'urgent' || priority === 'high' ? 'currentColor' : 'none'" />
    <span v-if="showLabel">{{ priorityLabel(priority) }}</span>
    <span v-else class="sr-only">{{ t('common.priority.flagTitle', { level: priorityLabel(priority) }) }}</span>
  </span>
</template>

<style scoped>
.flag { display: inline-flex; align-items: center; gap: 4px; font-size: var(--text-xs); font-weight: var(--weight-medium); }
.flag svg { width: 12px; height: 12px; }
.p-low { color: var(--prio-low); }
.p-medium { color: var(--prio-medium); }
.p-high { color: var(--prio-high); }
.p-urgent { color: var(--prio-urgent); }
</style>
