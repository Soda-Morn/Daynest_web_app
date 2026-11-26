<script setup>
import { computed, defineAsyncComponent, watch } from 'vue'
import MonthView from '@/components/calendar/MonthView.vue'
import { useUiStore } from '@/stores/ui'
import { useSettingsStore } from '@/stores/settings'
import { useIsMobile } from '@/composables/useMediaQuery'
import { useCalendarNav } from '@/composables/useCalendarNav'
import { useCalendarFilter } from '@/composables/useCalendarFilter'
import { useGoalStore } from '@/stores/goals'
import { addDays } from '@/utils/date'
import { Target, X } from 'lucide-vue-next'
import { t } from '@/i18n'

// Views other than the default month view are loaded on demand.
const TimeGridView = defineAsyncComponent(() => import('@/components/calendar/TimeGridView.vue'))
const AgendaView = defineAsyncComponent(() => import('@/components/calendar/AgendaView.vue'))
const DayPlanner = defineAsyncComponent(() => import('@/components/calendar/DayPlanner.vue'))

const ui = useUiStore()
const settings = useSettingsStore()
const isMobile = useIsMobile()
const nav = useCalendarNav()

const weekDays = computed(() => Array.from({ length: 7 }, (_, i) => addDays(nav.weekStart.value, i)))

// Phone and desktop each open in their own remembered view.
watch(isMobile, (m) => (ui.calendarView = m ? settings.settings.calendarViewMobile : settings.settings.calendarView), { immediate: true })

/* Goal filter: only shown when there are goals to pick from. */
const goals = useGoalStore()
const { goalId } = useCalendarFilter()
const goalOptions = computed(() => goals.sortedGoals.filter((g) => g.status === 'active' || g.status === 'paused' || g.id === goalId.value))
const filteredGoal = computed(() => (goalId.value ? goals.goalById.get(goalId.value) : null))
function setGoalFilter(id) {
  ui.calendarGoalId = id || null
}

function openDay(d) {
  ui.selectedDate = d
  nav.setView('day')
}
</script>

<template>
  <div class="cal-page" :class="{ mobile: isMobile }">
    <div v-if="goalOptions.length" class="goal-filter" :class="{ on: filteredGoal }" :style="{ '--gc': filteredGoal?.color || 'var(--primary)' }">
      <Target class="gf-ic" aria-hidden="true" />
      <select class="gf-select" :value="goalId ?? ''" :aria-label="t('calendar.filter.label')" @change="setGoalFilter(($event.target).value)">
        <option value="">{{ t('calendar.filter.allTasks') }}</option>
        <option v-for="g in goalOptions" :key="g.id" :value="g.id">{{ t('calendar.filter.goalOption', { title: g.title }) }}</option>
      </select>
      <button v-if="filteredGoal" type="button" class="gf-clear" :aria-label="t('calendar.filter.clear')" @click="setGoalFilter(null)"><X /></button>
    </div>
    <template v-if="isMobile">
      <div v-if="ui.calendarView === 'month'" class="month-phone"><MonthView @open-day="openDay" /></div>
      <div v-else-if="ui.calendarView === 'week' || ui.calendarView === 'day'" class="surface flush"><DayPlanner /></div>
      <AgendaView v-else />
    </template>
    <template v-else>
      <AgendaView v-if="ui.calendarView === 'agenda'" />
      <div v-else class="surface">
        <MonthView v-if="ui.calendarView === 'month'" @open-day="openDay" />
        <TimeGridView v-else-if="ui.calendarView === 'week'" :days="weekDays" @open-day="openDay" />
        <DayPlanner v-else />
      </div>
    </template>
  </div>
</template>

<style scoped>
.cal-page { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.goal-filter {
  display: flex; align-items: center; gap: 6px; align-self: flex-end; max-width: min(320px, calc(100% - 2 * var(--space-6)));
  margin: 0 var(--space-6) var(--space-2); padding: 0 4px 0 10px; height: 30px;
  border: 1px solid var(--border); border-radius: var(--radius-full); background: var(--surface);
  font-size: var(--text-sm); color: var(--text-2);
}
.goal-filter.on { border-color: var(--gc); background: color-mix(in srgb, var(--gc) 14%, var(--surface)); color: var(--text); }
.gf-ic { width: 14px; height: 14px; flex-shrink: 0; color: var(--gc); }
.gf-select { min-width: 0; flex: 1; height: 100%; border: 0; background: transparent; color: inherit; font: inherit; outline: none; text-overflow: ellipsis; }
.gf-clear { display: grid; place-items: center; width: 22px; height: 22px; flex-shrink: 0; border: 0; border-radius: 50%; background: none; color: var(--text-3); }
.gf-clear:hover { background: var(--surface-hover); color: var(--text); }
.gf-clear svg { width: 13px; height: 13px; }
.mobile .goal-filter { align-self: stretch; max-width: none; margin: var(--space-1) var(--space-2) var(--space-1); }
@media (max-width: 1023px) { .goal-filter { margin-left: var(--space-3); margin-right: var(--space-3); } }
.surface {
  flex: 1;
  min-height: 0;
  margin: 0 var(--space-6) var(--space-6);
  overflow: hidden;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-xs);
}
.surface.flush { margin: 0; border-radius: 0; border-left: 0; border-right: 0; padding-bottom: calc(var(--bottom-nav-height) + env(safe-area-inset-bottom)); }
@media (max-width: 1023px) { .surface { margin: 0 var(--space-3) var(--space-3); } }
/* Phone month: a soft white card on the cream page, above the bottom bar. */
.month-phone {
  flex: 1;
  min-height: 0;
  margin: var(--space-1) var(--space-2) calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + var(--space-2));
  border-radius: 22px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}
</style>
