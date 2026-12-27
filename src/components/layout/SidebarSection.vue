<script setup>
import { ref } from 'vue'
import { ChevronRight } from 'lucide-vue-next'

/**
 * Collapsible sidebar section, closed by default. Once opened, the state is
 * remembered per section in this browser only (a viewer convenience, not a
 * synced preference).
 */
const props = defineProps({
  /** Unique key: used for the storage key and the heading/body ids. */
  id: { type: String, required: true },
  title: { type: String, required: true },
})

const STORAGE_KEY = `daynest:sidebar-section:${props.id}`
const read = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'open'
  } catch {
    return false
  }
}
const open = ref(read())
function toggle() {
  open.value = !open.value
  try {
    localStorage.setItem(STORAGE_KEY, open.value ? 'open' : 'closed')
  } catch {
    /* not remembered in private mode */
  }
}
</script>

<template>
  <section class="sec" :aria-labelledby="`sec-${id}`">
    <div class="sec-head">
      <button
        :id="`sec-${id}`"
        type="button"
        class="sec-toggle section-title"
        :aria-expanded="open"
        :aria-controls="`sec-body-${id}`"
        @click="toggle"
      >
        <ChevronRight class="chev" :class="{ open }" />
        <span>{{ title }}</span>
      </button>
      <slot name="actions" />
    </div>
    <div v-show="open" :id="`sec-body-${id}`">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.sec { display: grid; gap: 2px; }
.sec-head { display: flex; align-items: center; justify-content: space-between; min-height: 28px; padding: 0 4px 2px 4px; }
.sec-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px 0 4px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  text-align: left;
  transition: color var(--dur-fast) var(--ease);
}
.sec-toggle:hover { color: var(--text); }
.chev { width: 14px; height: 14px; flex-shrink: 0; transition: transform var(--dur-fast) var(--ease); }
.chev.open { transform: rotate(90deg); }
</style>
