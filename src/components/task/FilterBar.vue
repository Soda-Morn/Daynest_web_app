<script setup>
import { computed } from 'vue'
import { Check, Flag, SlidersHorizontal, Target, X } from 'lucide-vue-next'
import Dropdown from '@/components/ui/Dropdown.vue'
import { PRIORITIES } from '@/constants'
import { useCollectionsStore } from '@/stores/collections'
import { useGoalStore } from '@/stores/goals'
import { t } from '@/i18n'
import { priorityLabel } from '@/i18n/labels'
const props = defineProps({
  modelValue: { type: Object, required: true },
  quick: { type: Array, default: () => ['all', 'today', 'upcoming', 'overdue', 'unscheduled', 'completed'] },
  hideLists: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])
const collections = useCollectionsStore()
const goals = useGoalStore()
const goalIds = computed(() => props.modelValue.goalIds ?? [])
const goalOptions = computed(() => goals.sortedGoals.filter((g) => g.status !== 'archived' || goalIds.value.includes(g.id)))

const LABEL_KEYS = {
  all: 'tasks.filters.all',
  today: 'common.date.today',
  upcoming: 'tasks.filters.upcoming',
  overdue: 'tasks.filters.overdue',
  unscheduled: 'common.date.noDate',
  completed: 'common.status.completed',
}

const extraCount = computed(
  () => props.modelValue.priorities.length + props.modelValue.calendarIds.length + props.modelValue.listIds.length + goalIds.value.length,
)

function set(patch) {
  emit('update:modelValue', { ...props.modelValue, ...patch })
}
function toggle(key, value) {
  const arr = props.modelValue[key] ?? []
  set({ [key]: arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value] })
}
</script>

<template>
  <div class="filters">
    <div v-if="quick.length" class="quick" role="toolbar" :aria-label="t('tasks.filters.quickFilters')">
      <button
        v-for="q in quick"
        :key="q"
        type="button"
        class="chip"
        :aria-pressed="modelValue.quick === q"
        @click="set({ quick: q })"
      >
        {{ t(LABEL_KEYS[q]) }}
      </button>
    </div>
    <Dropdown placement="bottom-end" :width="260" :label="t('tasks.filters.filters')">
      <template #trigger="{ toggle: openMenu }">
        <button type="button" class="chip" :class="{ active: extraCount }" @click="openMenu">
          <SlidersHorizontal />{{ t('tasks.filters.filters') }}<span v-if="extraCount" class="count">{{ extraCount }}</span>
        </button>
      </template>
      <div class="menu-label">{{ t('common.priority.label') }}</div>
      <button
        v-for="p in PRIORITIES"
        :key="p.value"
        type="button"
        role="menuitemcheckbox"
        class="menu-item"
        :aria-checked="modelValue.priorities.includes(p.value)"
        @click="toggle('priorities', p.value)"
      >
        <Flag :class="`p-${p.value}`" />{{ priorityLabel(p.value) }}
        <Check v-if="modelValue.priorities.includes(p.value)" class="tick" />
      </button>
      <div class="menu-sep" />
      <div class="menu-label">{{ t('tasks.fields.calendar') }}</div>
      <button
        v-for="c in collections.sortedCalendars"
        :key="c.id"
        type="button"
        role="menuitemcheckbox"
        class="menu-item"
        :aria-checked="modelValue.calendarIds.includes(c.id)"
        @click="toggle('calendarIds', c.id)"
      >
        <span class="dot" :style="{ '--c': c.color }" />{{ c.name }}
        <Check v-if="modelValue.calendarIds.includes(c.id)" class="tick" />
      </button>
      <template v-if="!hideLists">
        <div class="menu-sep" />
        <div class="menu-label">{{ t('tasks.fields.list') }}</div>
        <button
          v-for="l in collections.sortedLists"
          :key="l.id"
          type="button"
          role="menuitemcheckbox"
          class="menu-item"
          :aria-checked="modelValue.listIds.includes(l.id)"
          @click="toggle('listIds', l.id)"
        >
          <span class="dot" :style="{ '--c': l.color }" />{{ l.name }}
          <Check v-if="modelValue.listIds.includes(l.id)" class="tick" />
        </button>
      </template>
      <template v-if="goalOptions.length">
        <div class="menu-sep" />
        <div class="menu-label">{{ t('tasks.fields.goal') }}</div>
        <button
          v-for="g in goalOptions"
          :key="g.id"
          type="button"
          role="menuitemcheckbox"
          class="menu-item"
          :aria-checked="goalIds.includes(g.id)"
          @click="toggle('goalIds', g.id)"
        >
          <Target :style="{ color: g.color || 'var(--primary)' }" />{{ g.title }}
          <Check v-if="goalIds.includes(g.id)" class="tick" />
        </button>
      </template>
    </Dropdown>
    <button v-if="extraCount" type="button" class="chip" :aria-label="t('tasks.filters.clearFilters')" @click="set({ priorities: [], calendarIds: [], listIds: [], goalIds: [] })">
      <X />{{ t('common.actions.clear') }}
    </button>
  </div>
</template>

<style scoped>
.filters { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.quick { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; max-width: 100%; }
.quick::-webkit-scrollbar { display: none; }
.count { display: grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--primary); color: var(--primary-contrast); font-size: 11px; }
.tick { margin-left: auto; color: var(--primary) !important; }
.p-low { color: var(--prio-low) !important; }
.p-medium { color: var(--prio-medium) !important; }
.p-high { color: var(--prio-high) !important; }
.p-urgent { color: var(--prio-urgent) !important; }
@media (max-width: 767px) {
  .filters { flex-wrap: nowrap; }
  .quick { flex: 1; min-width: 0; }
}
</style>
