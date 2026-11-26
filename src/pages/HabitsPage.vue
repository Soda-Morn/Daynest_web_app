<script setup>
import { computed, ref } from 'vue'
import { Check, Flame, Pencil, Plus } from 'lucide-vue-next'
import EmptyState from '@/components/ui/EmptyState.vue'
import HabitDialog from '@/components/habit/HabitDialog.vue'
import { useHabitStore } from '@/stores/habits'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { addDays, formatDate, formatTime, fromKey } from '@/utils/date'
import { frequencyLabel, periodUnit, progressOn, streakOf } from '@/utils/habits'
import { t } from '@/i18n'

/** Habits: check off the last seven days, see this period's progress and the streak. */
const store = useHabitStore()
const settings = useSettingsStore()
const ui = useUiStore()

const DAYS = 7
const days = computed(() =>
  Array.from({ length: DAYS }, (_, i) => {
    const key = addDays(ui.today, i - (DAYS - 1))
    return {
      key,
      weekday: formatDate(key, { weekday: 'narrow' }),
      day: fromKey(key).getDate(),
      long: formatDate(key, { weekday: 'long', month: 'long', day: 'numeric' }),
      isToday: key === ui.today,
    }
  }),
)

const rows = computed(() => {
  const wso = settings.settings.weekStartsOn
  return store.sortedHabits.map((h) => {
    const done = store.doneDates(h.id)
    const progress = progressOn(h, done, ui.today, wso)
    return { habit: h, done, progress, streak: streakOf(h, done, ui.today, wso) }
  })
})

const summary = computed(() => {
  const r = rows.value
  // "Left today": not checked today and the period's goal isn't reached yet.
  const doneToday = r.filter((x) => x.done.has(ui.today)).length
  const open = r.filter((x) => !x.done.has(ui.today) && !x.progress.met).length
  return {
    doneToday,
    dueToday: doneToday + open,
    onTrack: r.filter((x) => x.progress.met).length,
    best: r.reduce((m, x) => Math.max(m, x.streak), 0),
  }
})

const progressLabel = (r) => t(`habits.progress.${r.habit.frequency}`, { count: r.progress.count, target: r.progress.target })
const streakLabel = (r) => t(`habits.streak.${periodUnit(r.habit.frequency)}`, { count: r.streak })
const streakTitle = (r) => t(`habits.streak.${periodUnit(r.habit.frequency)}Title`, { count: r.streak })

const dialogOpen = ref(false)
const editingId = ref(null)
function openNew() {
  editingId.value = null
  dialogOpen.value = true
}
function openEdit(id) {
  editingId.value = id
  dialogOpen.value = true
}
</script>

<template>
  <div class="page">
    <div class="page-inner habits">
      <div class="head">
        <dl v-if="rows.length" class="ledger summary" :aria-label="t('habits.summary.label')">
          <div><dt>{{ t('habits.summary.doneToday') }}</dt><dd>{{ summary.doneToday }}<span class="of">/{{ summary.dueToday }}</span></dd></div>
          <div><dt>{{ t('habits.summary.goalsMet') }}</dt><dd>{{ summary.onTrack }}<span class="of">/{{ rows.length }}</span></dd></div>
          <div><dt>{{ t('habits.summary.bestStreak') }}</dt><dd>{{ summary.best }}</dd></div>
        </dl>
        <button type="button" class="btn btn-primary new" @click="openNew"><Plus />{{ t('habits.page.newHabit') }}</button>
      </div>

      <template v-if="rows.length">
        <div class="grid-head" aria-hidden="true">
          <span />
          <div class="days">
            <span v-for="d in days" :key="d.key" class="day-lbl" :class="{ today: d.isToday }">
              <span class="wd">{{ d.weekday }}</span><span class="dn">{{ d.day }}</span>
            </span>
          </div>
        </div>

        <ul class="list">
          <li v-for="r in rows" :key="r.habit.id" class="card row" :style="{ '--c': r.habit.color }">
            <div class="info">
              <button type="button" class="name-btn" :title="t('habits.page.edit', { name: r.habit.name })" @click="openEdit(r.habit.id)">
                <span class="name">{{ r.habit.name }}</span>
                <Pencil class="edit-ic" aria-hidden="true" />
              </button>
              <p v-if="r.habit.description" class="desc">{{ r.habit.description }}</p>
              <p class="meta">
                <span>{{ frequencyLabel(r.habit) }}<template v-if="r.habit.time"> · {{ formatTime(r.habit.time, settings.settings.timeFormat) }}</template></span>
                <span v-if="r.habit.frequency !== 'daily'" class="prog" :class="{ met: r.progress.met }">
                  {{ progressLabel(r) }}
                </span>
                <span v-if="r.streak" class="streak" :title="streakTitle(r)">
                  <Flame aria-hidden="true" />{{ streakLabel(r) }}
                </span>
              </p>
            </div>
            <div class="days" role="group" :aria-label="t('habits.page.lastDays', { name: r.habit.name, count: DAYS })">
              <button
                v-for="d in days"
                :key="d.key"
                type="button"
                class="check"
                :class="{ on: r.done.has(d.key), today: d.isToday }"
                :aria-pressed="r.done.has(d.key)"
                :aria-label="t('habits.page.dayCheck', { name: r.habit.name, date: d.long })"
                :title="d.long"
                @click="store.toggle(r.habit.id, d.key)"
              >
                <Check v-if="r.done.has(d.key)" :stroke-width="3" />
              </button>
            </div>
          </li>
        </ul>
      </template>

      <EmptyState v-else mood="happy" :title="t('habits.empty.title')" :text="t('habits.empty.text')">
        <button type="button" class="btn btn-primary" @click="openNew"><Plus />{{ t('habits.empty.cta') }}</button>
      </EmptyState>
    </div>
    <HabitDialog :open="dialogOpen" :habit-id="editingId" @close="dialogOpen = false" />
  </div>
</template>

<style scoped>
.habits { --check: 36px; --gap: 6px; display: grid; gap: var(--space-3); }
.head { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; margin-bottom: var(--space-3); }
.summary { flex: 1; min-width: 260px; }
.of { font-size: var(--text-sm); color: var(--text-3); font-weight: var(--weight-medium); }
.new { margin-left: auto; }

/* Name column + seven day columns, the same on every row. */
.grid-head, .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--space-4); }
.grid-head { padding: 0 var(--space-4); }
.days { display: grid; grid-template-columns: repeat(7, var(--check)); gap: var(--gap); }
.day-lbl { display: grid; justify-items: center; font-size: var(--text-xs); color: var(--text-3); line-height: 1.3; }
.day-lbl .dn { font-weight: var(--weight-semibold); color: var(--text-2); font-variant-numeric: tabular-nums; }
.day-lbl.today .wd, .day-lbl.today .dn { color: var(--primary-text); }

.list { display: grid; gap: var(--space-2); }
.row { position: relative; padding: var(--space-3) var(--space-4); overflow: hidden; }
.row::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--c); }
.info { min-width: 0; display: grid; gap: 2px; }
.name-btn { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0; border: 0; background: none; text-align: left; color: var(--text); }
.name { font-weight: var(--weight-semibold); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.edit-ic { width: 13px; height: 13px; flex-shrink: 0; color: var(--text-3); opacity: 0; transition: opacity var(--dur-fast) var(--ease); }
.name-btn:hover .edit-ic, .name-btn:focus-visible .edit-ic { opacity: 1; }
.desc { font-size: var(--text-sm); color: var(--text-2); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-size: var(--text-xs); color: var(--text-3); }
.prog.met { color: var(--success-text); font-weight: var(--weight-semibold); }
.streak { display: inline-flex; align-items: center; gap: 3px; color: var(--text-2); font-weight: var(--weight-semibold); }
.streak svg { width: 13px; height: 13px; color: #e0965a; }

.check {
  display: grid; place-items: center; width: var(--check); height: var(--check); padding: 0;
  border: 2px solid color-mix(in srgb, var(--c) 45%, var(--border)); border-radius: 50%;
  background: transparent; color: #fff;
  transition: background var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
  -webkit-tap-highlight-color: transparent;
}
.check:hover { background: color-mix(in srgb, var(--c) 14%, transparent); }
.check:active { transform: scale(0.9); }
.check.today { border-color: var(--c); }
.check.on { background: var(--c); border-color: var(--c); }
.check svg { width: 16px; height: 16px; }

/* Phones: the days go under the name and share the card's full width. */
@media (max-width: 640px) {
  .habits { --check: 100%; }
  .grid-head, .row { grid-template-columns: 1fr; gap: var(--space-2); }
  .grid-head > span:first-child { display: none; }
  .days { grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .check { width: auto; height: auto; aspect-ratio: 1; max-width: 44px; justify-self: center; width: 100%; }
  .edit-ic { opacity: 1; }
  .new { margin-left: 0; width: 100%; justify-content: center; }
  .summary { min-width: 0; width: 100%; }
}
</style>
