<script setup>
import { t } from '@/i18n'

/** Thin progress bar (transform-only animation). */
defineProps({
  percent: { type: Number, required: true },
  color: { type: String, default: null },
  label: { type: String, default: '' },
})
</script>

<template>
  <div
    class="pb"
    role="progressbar"
    :aria-valuenow="percent"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-label="label || t('goals.progress.complete', { percent })"
    :style="{ '--c': color || 'var(--primary)' }"
  >
    <span class="fill" :style="{ transform: `scaleX(${percent / 100})` }" />
  </div>
</template>

<style scoped>
.pb { height: 6px; border-radius: 3px; background: var(--surface-sunken); overflow: hidden; }
.fill { display: block; height: 100%; background: var(--c); transform-origin: left; transition: transform var(--dur-slow) var(--ease-out); }
</style>
