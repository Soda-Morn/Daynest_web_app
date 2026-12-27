<script setup>
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { t } from '@/i18n'

/** Previous / next pager with a "Page X of Y" label. `v-model` is the 1-based page. */
const page = defineModel({ type: Number, required: true })
defineProps({
  pageCount: { type: Number, required: true },
})
</script>

<template>
  <nav v-if="pageCount > 1" class="pager" :aria-label="t('common.pagination.label')">
    <button type="button" class="icon-btn sm" :disabled="page <= 1" :aria-label="t('common.pagination.previous')" :title="t('common.pagination.previous')" @click="page--"><ChevronLeft /></button>
    <span class="status" aria-live="polite">{{ t('common.pagination.status', { page, total: pageCount }) }}</span>
    <button type="button" class="icon-btn sm" :disabled="page >= pageCount" :aria-label="t('common.pagination.next')" :title="t('common.pagination.next')" @click="page++"><ChevronRight /></button>
  </nav>
</template>

<style scoped>
.pager { display: flex; align-items: center; justify-content: center; gap: var(--space-3); padding: var(--space-4) 0; }
.status { font-size: var(--text-sm); color: var(--text-2); font-variant-numeric: tabular-nums; }
.icon-btn:disabled { opacity: 0.4; pointer-events: none; }
</style>
