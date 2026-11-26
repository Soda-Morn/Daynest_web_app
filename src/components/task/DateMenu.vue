<script setup>
import { computed } from 'vue'
import { CalendarDays, CalendarX2, Sofa, Sun, Sunrise } from 'lucide-vue-next'
import Dropdown from '@/components/ui/Dropdown.vue'
import MiniCalendar from '@/components/ui/MiniCalendar.vue'
import { addDays, formatDate, weekday } from '@/utils/date'
import { useUiStore } from '@/stores/ui'
import { t as tr } from '@/i18n'

/** Quick reschedule menu: common choices + a month picker. */
defineProps({
  modelValue: { type: [String, null], required: true },
  allowClear: { type: Boolean, default: true },
  placement: { type: String, default: 'bottom-start' },
})
const emit = defineEmits(['pick'])
const ui = useUiStore()

const options = computed(() => {
  const t = ui.today
  const wd = weekday(t)
  const sat = addDays(t, (6 - wd + 7) % 7 || 7)
  const nextMon = addDays(t, (1 - wd + 7) % 7 || 7)
  return [
    { id: 'today', label: tr('common.date.today'), date: t, icon: Sun },
    { id: 'tomorrow', label: tr('common.date.tomorrow'), date: addDays(t, 1), icon: Sunrise },
    { id: 'weekend', label: tr('tasks.dateMenu.thisWeekend'), date: wd === 6 || wd === 0 ? t : sat, icon: Sofa },
    { id: 'nextWeek', label: tr('common.date.nextWeek'), date: nextMon, icon: CalendarDays },
  ]
})

function choose(d, close) {
  emit('pick', d)
  close()
}
</script>

<template>
  <Dropdown :placement="placement" :width="268" :label="tr('tasks.dateMenu.chooseDate')">
    <template #trigger="{ toggle, open }">
      <slot :toggle="toggle" :open="open" />
    </template>
    <template #default="{ close }">
      <button v-for="o in options" :key="o.id" type="button" role="menuitem" class="menu-item" @click="choose(o.date, close)">
        <component :is="o.icon" />
        {{ o.label }}
        <span class="hint">{{ formatDate(o.date, { weekday: 'short' }) }}</span>
      </button>
      <button v-if="allowClear && modelValue" type="button" role="menuitem" class="menu-item" @click="choose(null, close)">
        <CalendarX2 />
        {{ tr('common.date.noDate') }}
      </button>
      <div class="menu-sep" />
      <div class="pad">
        <MiniCalendar :model-value="modelValue" @select="(d) => choose(d, close)" />
      </div>
    </template>
  </Dropdown>
</template>

<style scoped>
.pad { padding: 4px; }
</style>
