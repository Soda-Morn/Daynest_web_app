<script setup>
import { useId } from 'vue'

/**
 * Small flag drawn in SVG: emoji flags don't render on Windows (they show as
 * "GB" / "KH" letters), so these look the same on every device. Both are
 * shown in the same 3:2 box (the UK flag is cropped slightly at the sides).
 */
defineProps({
  code: { type: String, required: true }, // 'en' | 'km'
  size: { type: Number, default: 20 },
})
const id = useId()
</script>

<template>
  <svg
    class="flag"
    :width="size"
    :height="Math.round((size * 2) / 3)"
    :viewBox="code === 'en' ? '0 0 60 30' : '0 0 60 40'"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    <template v-if="code === 'en'">
      <!-- United Kingdom (standard Union Jack geometry) -->
      <clipPath :id="`${id}-t`"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" :clip-path="`url(#${id}-t)`" stroke="#C8102E" stroke-width="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6" />
    </template>
    <template v-else-if="code === 'km'">
      <!-- Cambodia: blue, red (double height), blue, with Angkor Wat -->
      <rect width="60" height="40" fill="#032EA1" />
      <rect y="10" width="60" height="20" fill="#E00025" />
      <g fill="#fff">
        <rect x="16" y="26.5" width="28" height="1.8" />
        <rect x="18" y="23" width="24" height="3.5" />
        <path d="M27,23 L28.4,16 L30,12 L31.6,16 L33,23 Z" />
        <path d="M21.5,23 L22.6,18 L23.5,15.5 L24.4,18 L25.5,23 Z" />
        <path d="M34.5,23 L35.6,18 L36.5,15.5 L37.4,18 L38.5,23 Z" />
        <path d="M18,23 L19,19.5 L20,23 Z" />
        <path d="M40,23 L41,19.5 L42,23 Z" />
      </g>
    </template>
  </svg>
</template>

<style scoped>
.flag { display: block; flex-shrink: 0; border-radius: 3px; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.12); }
</style>
