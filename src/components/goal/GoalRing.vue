<script setup>
import { computed } from 'vue'
import GoalIcon from './GoalIcon.vue'
import { t } from '@/i18n'

/**
 * A goal's progress as a ring in the goal's colour, with its icon (or the
 * percentage) in the middle. Bounces a little when it reaches 100%.
 */
const props = defineProps({
  percent: { type: Number, required: true },
  color: { type: String, default: null },
  icon: { type: String, default: 'target' },
  size: { type: Number, default: 56 },
  stroke: { type: Number, default: 5 },
  /** Show the percentage in the middle instead of the icon. */
  showPercent: { type: Boolean, default: false },
  label: { type: String, default: '' },
})
const r = computed(() => (props.size - props.stroke) / 2)
const circ = computed(() => 2 * Math.PI * r.value)
const done = computed(() => props.percent >= 100)
</script>

<template>
  <div
    class="gring"
    :class="{ done }"
    :style="{ '--c': color || 'var(--primary)', width: size + 'px', height: size + 'px' }"
    role="progressbar"
    :aria-valuenow="percent"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-label="label || t('goals.progress.complete', { percent })"
  >
    <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`" aria-hidden="true">
      <circle :cx="size / 2" :cy="size / 2" :r="r" class="track" :stroke-width="stroke" />
      <circle :cx="size / 2" :cy="size / 2" :r="r" class="bar" :stroke-width="stroke" :stroke-dasharray="circ" :stroke-dashoffset="circ * (1 - Math.min(100, percent) / 100)" />
    </svg>
    <span v-if="showPercent" class="pct" :style="{ fontSize: Math.round(size * 0.26) + 'px' }">{{ percent }}<small>%</small></span>
    <GoalIcon v-else :icon="icon" :color="color" :size="Math.round(size - stroke * 2 - 8)" class="ic" />
  </div>
</template>

<style scoped>
.gring { position: relative; display: grid; place-items: center; flex-shrink: 0; }
svg { position: absolute; inset: 0; transform: rotate(-90deg); }
circle { fill: none; stroke-linecap: round; }
.track { stroke: color-mix(in srgb, var(--c) 16%, var(--surface-sunken)); }
.bar { stroke: var(--c); transition: stroke-dashoffset var(--dur-slow) var(--ease-out); }
.ic { border-radius: 50%; }
.pct { font-weight: var(--weight-bold); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; line-height: 1; }
.pct small { font-size: 0.55em; color: var(--text-3); font-weight: var(--weight-semibold); }
.done { animation: ring-pop 600ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
@keyframes ring-pop { 0% { transform: scale(0.9); } 60% { transform: scale(1.06); } 100% { transform: scale(1); } }
@media (prefers-reduced-motion: reduce) { .done { animation: none; } }
</style>
