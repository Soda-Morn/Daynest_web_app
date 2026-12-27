<script setup>
import { computed, ref } from 'vue'
import { CalendarCheck, CalendarDays, CircleCheckBig, Flame, Percent, Search, Sun, Target, Trophy, X } from 'lucide-vue-next'
import FilterBar from '@/components/task/FilterBar.vue'
import GroupedTaskList from '@/components/task/GroupedTaskList.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Segmented from '@/components/ui/Segmented.vue'
import { useTaskStore } from '@/stores/tasks'
import { useCollectionsStore } from '@/stores/collections'
import { useGoalStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { useStats } from '@/composables/useStats'
import { formatDate, relativeDayLabel, toKey } from '@/utils/date'
import { bestDay, chartBuckets, countBetween, longestStreak, periodRange } from '@/utils/completed'
import { emptyFilter, isFilterActive, makePredicate } from '@/utils/filters'
import { occurrenceInstance, oneOffInstance } from '@/utils/task'
import { t as tr } from '@/i18n'

/**
 * Completed: a look back. Four key numbers, an activity chart and highlights
 * for the chosen period, then the history of completed tasks (search, filter,
 * sort). Everything is derived from the tasks' completion timestamps.
 */
const store = useTaskStore()
const collections = useCollectionsStore()
const goals = useGoalStore()
const settings = useSettingsStore()
const ui = useUiStore()
const stats = useStats()
const byDay = stats.completionsByDay

/** Completed tasks (and recurring occurrences), newest first. */
const completed = computed(() => {
  const out = []
  for (const t of store.byId.values()) {
    if (!t.recurrence) {
      if (t.status === 'completed') out.push(oneOffInstance(t))
      continue
    }
    for (const [d, o] of Object.entries(t.overrides)) if (o.status === 'completed' && !o.deleted) out.push(occurrenceInstance(t, d))
  }
  return out.sort((a, b) => ((b.completedAt ?? '') > (a.completedAt ?? '') ? 1 : -1))
})
const dayOf = (i) => (i.completedAt ? toKey(new Date(i.completedAt)) : null)

/* ---- Period (drives the chart, highlights and history) ---- */
const PERIOD_KEY = 'daynest:completed-period'
const readPeriod = () => {
  try {
    const v = localStorage.getItem(PERIOD_KEY)
    return ['week', 'month', 'year', 'all'].includes(v) ? v : 'month'
  } catch {
    return 'month'
  }
}
const period = ref(readPeriod())
function setPeriod(v) {
  period.value = v
  try {
    if (v !== 'custom') localStorage.setItem(PERIOD_KEY, v)
  } catch {
    /* not remembered in private mode */
  }
}
const PERIODS = computed(() => [
  { value: 'week', label: tr('common.date.thisWeek') },
  { value: 'month', label: tr('pages.completed.thisMonth') },
  { value: 'year', label: tr('pages.completed.thisYear') },
  { value: 'all', label: tr('pages.completed.allTime') },
  { value: 'custom', label: tr('pages.completed.custom') },
])
const custom = ref({ start: '', end: '' })
const firstDay = computed(() => {
  let first = null
  for (const d of byDay.value.keys()) if (!first || d < first) first = d
  return first
})
const range = computed(() => periodRange(period.value, ui.today, { weekStartsOn: settings.settings.weekStartsOn, first: firstDay.value, custom: custom.value }))
/** The part of the period that has already happened. */
const pastEnd = computed(() => (range.value.end > ui.today ? ui.today : range.value.end))
const periodTotal = computed(() => countBetween(byDay.value, range.value.start, range.value.end))

/* ---- Key numbers ---- */
/** Share of the tasks planned in the period (up to today) that got done. Cancelled ones don't count. */
const rate = computed(() => {
  const { start } = range.value
  if (start > pastEnd.value) return null
  const seen = new Set()
  let planned = 0
  let done = 0
  for (const list of store.dayMap(start, pastEnd.value).values()) {
    for (const i of list) {
      if (seen.has(i.key) || i.status === 'cancelled') continue
      seen.add(i.key)
      planned++
      if (i.status === 'completed') done++
    }
  }
  return planned ? Math.round((done / planned) * 100) : null
})
const cards = computed(() => [
  { key: 'total', icon: CircleCheckBig, tone: 'primary', label: tr('pages.completed.stats.total'), value: completed.value.length },
  { key: 'week', icon: CalendarCheck, tone: 'green', label: tr('common.date.thisWeek'), value: stats.week.value.total },
  { key: 'month', icon: CalendarDays, tone: 'blue', label: tr('pages.completed.thisMonth'), value: stats.month.value.total },
  { key: 'rate', icon: Percent, tone: 'yellow', label: tr('pages.completed.stats.rate'), value: rate.value === null ? '—' : `${rate.value}%`, hint: tr('pages.completed.stats.rateHint') },
])

/* ---- Activity chart ---- */
const chart = computed(() => {
  const { unit, buckets } = chartBuckets(range.value.start, range.value.end)
  const spansYears = range.value.start.slice(0, 4) !== range.value.end.slice(0, 4)
  const label = (b) => {
    if (unit === 'year') return b.start.slice(0, 4)
    if (unit === 'month') return formatDate(b.start, spansYears ? { month: 'short', year: '2-digit' } : { month: 'short' })
    if (unit === 'week') return formatDate(b.start, { month: 'short', day: 'numeric' })
    return buckets.length <= 7 ? formatDate(b.start, { weekday: 'short' }) : String(Number(b.start.slice(8)))
  }
  const bars = buckets.map((b) => ({ ...b, count: countBetween(byDay.value, b.start, b.end), label: label(b), future: b.start > ui.today, today: b.start <= ui.today && ui.today <= b.end }))
  const max = Math.max(1, ...bars.map((b) => b.count))
  // Long charts label every few bars so the labels never collide.
  const every = bars.length <= 12 ? 1 : bars.length <= 16 ? 2 : Math.ceil(bars.length / 8)
  return { bars, max, every }
})
const chartSummary = computed(() => chart.value.bars.map((b) => tr('pages.completed.activity.bar', { label: b.label, count: b.count })).join(', '))

/* ---- Highlights (only facts the data supports) ---- */
const inPeriod = computed(() =>
  completed.value.filter((i) => {
    const d = dayOf(i)
    return d ? d >= range.value.start && d <= range.value.end : period.value === 'all'
  }),
)
const highlights = computed(() => {
  const out = []
  const { start, end } = range.value
  if (!periodTotal.value) return out
  out.push({ key: 'tasks', icon: CircleCheckBig, text: tr('pages.completed.highlights.tasks', { count: periodTotal.value }) })
  const goalIds = new Set(inPeriod.value.map((i) => i.task.goalId).filter((id) => id && goals.goalById.has(id)))
  if (goalIds.size) {
    const sub = [...goalIds].slice(0, 3).map((id) => goals.goalById.get(id).title).join(' · ')
    out.push({ key: 'goals', icon: Target, text: tr('pages.completed.highlights.goals', { count: goalIds.size }), sub })
  }
  const best = bestDay(byDay.value, start, end)
  if (best && periodTotal.value > 1) out.push({ key: 'best', icon: Sun, text: tr('pages.completed.highlights.bestDay', { date: formatDate(best.date, { weekday: 'long', month: 'short', day: 'numeric' }), count: best.count }) })
  const streak = longestStreak(byDay.value, start, end)
  if (streak > 1) out.push({ key: 'streak', icon: Flame, text: tr('pages.completed.highlights.streak', { count: streak }) })
  const reached = goals.goals.filter((g) => {
    if (g.status !== 'completed' || !g.completedAt) return false
    const d = toKey(new Date(g.completedAt))
    return d >= start && d <= end
  }).length
  if (reached) out.push({ key: 'reached', icon: Trophy, text: tr('pages.completed.highlights.reached', { count: reached }) })
  return out
})

/* ---- History ---- */
const filter = ref({ ...emptyFilter(), quick: 'completed' })
const sort = ref('newest')
const SORTS = computed(() => [
  { value: 'newest', label: tr('pages.completed.history.newest') },
  { value: 'oldest', label: tr('pages.completed.history.oldest') },
])
const names = {
  calendar: (id) => collections.calendarById.get(id)?.name ?? '',
  list: (id) => (id ? (collections.listById.get(id)?.name ?? '') : ''),
  goal: (id) => goals.goalById.get(id)?.title ?? '',
}
const filtered = computed(() => {
  const pred = makePredicate(filter.value, ui.today, names)
  const list = inPeriod.value.filter(pred)
  return sort.value === 'oldest' ? list.reverse() : list
})
const groups = computed(() => {
  const map = new Map()
  for (const i of filtered.value) {
    const k = dayOf(i) ?? 'unknown'
    const arr = map.get(k) ?? []
    arr.push(i)
    map.set(k, arr)
  }
  return [...map].map(([k, items]) => ({
    id: k,
    label: k === 'unknown' ? tr('common.date.earlier') : relativeDayLabel(k, ui.today),
    items,
  }))
})
const filtersOn = computed(() => isFilterActive({ ...filter.value, quick: 'all' }))
function clearFilters() {
  filter.value = { ...emptyFilter(), quick: 'completed' }
}
const resetKey = computed(() => [range.value.start, range.value.end, sort.value, JSON.stringify(filter.value)].join('|'))
</script>

<template>
  <div class="page">
    <div class="page-inner done-page">
      <p class="lead">{{ tr('pages.completed.subtitle') }}</p>

      <EmptyState v-if="!completed.length" mood="look" :title="tr('pages.completed.empty.title')" :text="tr('pages.completed.empty.text')" />

      <template v-else>
        <!-- Key numbers -->
        <dl class="stats" :aria-label="tr('pages.completed.summaryLabel')">
          <div v-for="c in cards" :key="c.key" class="card stat" :class="`t-${c.tone}`">
            <span class="stat-ic" aria-hidden="true"><component :is="c.icon" /></span>
            <dt>{{ c.label }}</dt>
            <dd>{{ c.value }}</dd>
            <p v-if="c.hint" class="stat-hint">{{ c.hint }}</p>
          </div>
        </dl>

        <!-- Period: drives everything below -->
        <div class="period">
          <div class="period-tabs"><Segmented :model-value="period" :options="PERIODS" :label="tr('pages.completed.periodLabel')" @update:model-value="setPeriod" /></div>
          <div v-if="period === 'custom'" class="custom">
            <label class="mini"><span>{{ tr('pages.completed.from') }}</span><input v-model="custom.start" class="input sm" type="date" :max="ui.today" /></label>
            <label class="mini"><span>{{ tr('pages.completed.to') }}</span><input v-model="custom.end" class="input sm" type="date" :max="ui.today" /></label>
          </div>
        </div>

        <div class="duo">
          <!-- Activity -->
          <section class="card box" aria-labelledby="act-h">
            <div class="box-head">
              <h2 id="act-h" class="section-title">{{ tr('pages.completed.activity.title') }}</h2>
              <span class="box-sum">{{ tr('pages.completed.activity.total', { count: periodTotal }) }}</span>
            </div>
            <div v-if="periodTotal" class="chart" :class="{ dense: chart.bars.length > 16 }" role="img" :aria-label="tr('pages.completed.activity.chartLabel', { summary: chartSummary })" :style="{ '--n': chart.bars.length }">
              <div v-for="(b, idx) in chart.bars" :key="b.start" class="col" :class="{ future: b.future, today: b.today }" :title="tr('pages.completed.activity.bar', { label: b.label, count: b.count })">
                <span class="num">{{ b.count || '' }}</span>
                <span class="bar" :style="{ transform: `scaleY(${b.count ? Math.max(0.06, b.count / chart.max) : 0.03})` }" />
                <span class="lbl">{{ idx % chart.every === 0 ? b.label : '' }}</span>
              </div>
            </div>
            <p v-else class="muted empty-chart">{{ tr('pages.completed.activity.empty') }}</p>
          </section>

          <!-- Highlights -->
          <section v-if="highlights.length" class="card box" aria-labelledby="hl-h">
            <h2 id="hl-h" class="section-title">{{ tr('pages.completed.highlights.title') }}</h2>
            <ul class="hl">
              <li v-for="h in highlights" :key="h.key">
                <span class="hl-ic" aria-hidden="true"><component :is="h.icon" /></span>
                <span class="hl-text">{{ h.text }}<small v-if="h.sub">{{ h.sub }}</small></span>
              </li>
            </ul>
          </section>
        </div>

        <!-- History -->
        <section class="history" aria-labelledby="hist-h">
          <div class="hist-head">
            <h2 id="hist-h" class="h2">{{ tr('pages.completed.history.title') }}</h2>
            <span class="muted">{{ tr('common.count.tasks', { count: filtered.length }) }}</span>
          </div>
          <div class="tools">
            <div class="search">
              <Search class="s-ic" aria-hidden="true" />
              <input v-model="filter.query" type="search" class="input s-input" :placeholder="tr('pages.completed.history.search')" :aria-label="tr('pages.completed.history.search')" />
              <button v-if="filter.query" type="button" class="s-clear" :aria-label="tr('nav.clearSearch')" @click="filter.query = ''"><X /></button>
            </div>
            <FilterBar v-model="filter" :quick="[]" />
            <Segmented v-model="sort" :options="SORTS" :label="tr('pages.completed.history.sortLabel')" class="sort" />
          </div>
          <GroupedTaskList v-if="filtered.length" :groups="groups" :reset-key="resetKey" />
          <EmptyState v-else mood="curious" :title="tr('pages.completed.history.noMatchesTitle')" :text="tr('pages.completed.history.noMatchesText')">
            <button v-if="filter.query || filtersOn" type="button" class="btn btn-secondary btn-sm" @click="clearFilters">{{ tr('pages.completed.history.clear') }}</button>
          </EmptyState>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.done-page { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-5); }
.lead { color: var(--text-3); font-size: var(--text-sm); margin-top: calc(var(--space-2) * -1); }

/* Key numbers */
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--space-3); margin: 0; }
.stat {
  display: grid; align-content: center; grid-template-columns: auto 1fr; grid-template-areas: 'ic dt' 'ic dd' 'hint hint';
  column-gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-4);
}
.stat-ic { grid-area: ic; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; background: var(--tint); color: var(--ink); }
.stat-ic svg { width: 18px; height: 18px; }
.stat dt { grid-area: dt; font-size: var(--text-xs); color: var(--text-3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.stat dd { grid-area: dd; margin: 0; font-size: var(--text-xl); font-weight: var(--weight-bold); font-variant-numeric: tabular-nums; line-height: 1.2; }
.stat-hint { grid-area: hint; margin-top: 4px; font-size: 11px; color: var(--text-3); }
/* Soft tints from the app palette (constants PALETTE). */
.t-primary { --tint: var(--primary-soft); --ink: var(--primary-text); }
.t-green { --tint: color-mix(in srgb, #8baf91 22%, var(--surface)); --ink: color-mix(in srgb, #8baf91, var(--chip-ink) var(--chip-ink-mix)); }
.t-blue { --tint: color-mix(in srgb, #91b5d3 24%, var(--surface)); --ink: color-mix(in srgb, #91b5d3, var(--chip-ink) var(--chip-ink-mix)); }
.t-yellow { --tint: color-mix(in srgb, #e6c477 26%, var(--surface)); --ink: color-mix(in srgb, #e6c477, var(--chip-ink) var(--chip-ink-mix)); }

/* Period */
.period { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-4); }
.period-tabs { max-width: 100%; overflow-x: auto; scrollbar-width: none; }
.period-tabs::-webkit-scrollbar { display: none; }
.period-tabs :deep(button) { white-space: nowrap; }
.custom { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-3); }
.mini { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-sm); color: var(--text-3); }
.input.sm { height: 32px; width: auto; padding: 0 8px; }

/* Activity + highlights */
.duo { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: var(--space-3); align-items: start; }
.duo > :only-child { grid-column: 1 / -1; }
.box { display: grid; gap: var(--space-3); padding: var(--space-4); }
.box-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-2); }
.box-sum { font-size: var(--text-sm); font-weight: var(--weight-semibold); color: var(--text-2); }
.chart { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: clamp(3px, 1vw, 10px); height: 150px; align-items: end; }
/* Many bars: thinner gaps and no per-bar numbers (the tooltip still has them). */
.chart.dense { gap: 3px; }
.chart.dense .num { visibility: hidden; }
/* One track as wide as the column, so a long label can't widen the bar. */
.col { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr auto; justify-items: center; gap: 4px; height: 100%; min-width: 0; }
.num { font-size: 10px; color: var(--text-3); font-variant-numeric: tabular-nums; min-height: 12px; }
.bar {
  align-self: end; width: 100%; max-width: 28px; height: 100%; border-radius: 6px 6px 3px 3px;
  background: color-mix(in srgb, var(--primary) 45%, var(--surface-sunken)); transform-origin: bottom;
  transition: transform var(--dur-slow) var(--ease-out), background var(--dur-fast) var(--ease);
}
.col:hover .bar, .col.today .bar { background: var(--primary); }
.col.future .bar { background: var(--surface-sunken); }
.lbl { font-size: 10px; color: var(--text-3); white-space: nowrap; min-height: 13px; }
.col.today .lbl { color: var(--primary-text); font-weight: var(--weight-semibold); }
.empty-chart { padding: var(--space-6) 0; text-align: center; }
.hl { display: grid; gap: var(--space-3); }
.hl li { display: flex; align-items: flex-start; gap: var(--space-3); font-size: var(--text-sm); }
.hl-ic { display: grid; place-items: center; width: 30px; height: 30px; flex-shrink: 0; border-radius: 10px; background: var(--surface-sunken); color: var(--primary-text); }
.hl-ic svg { width: 15px; height: 15px; }
.hl-text { display: grid; gap: 1px; padding-top: 5px; min-width: 0; }
.hl-text small { font-size: var(--text-xs); color: var(--text-3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

/* History */
.history { display: grid; gap: var(--space-3); }
.hist-head { display: flex; align-items: baseline; gap: var(--space-3); }
.h2 { font-size: var(--text-lg); font-weight: var(--weight-semibold); }
.muted { color: var(--text-3); font-size: var(--text-sm); }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.search { position: relative; flex: 1; min-width: 200px; max-width: 320px; }
.s-input { height: 34px; padding-left: 34px; padding-right: 30px; background: var(--surface); }
.s-input::-webkit-search-cancel-button { display: none; }
.s-ic { position: absolute; left: 11px; top: 50%; width: 16px; height: 16px; transform: translateY(-50%); color: var(--text-3); pointer-events: none; }
.s-clear { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); display: grid; place-items: center; width: 26px; height: 26px; border: 0; border-radius: 6px; background: none; color: var(--text-3); }
.s-clear svg { width: 14px; height: 14px; }
.sort { margin-left: auto; }

@media (max-width: 900px) {
  .stats { grid-template-columns: repeat(2, 1fr); }
  .duo { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .done-page { gap: var(--space-4); }
  .stat { padding: var(--space-3); column-gap: var(--space-2); }
  .stat-ic { width: 32px; height: 32px; border-radius: 10px; }
  .stat dd { font-size: var(--text-lg); }
  .chart { height: 120px; }
  .num { visibility: hidden; }
  .search { max-width: none; flex-basis: 100%; }
  .sort { margin-left: 0; }
}
@media (prefers-reduced-motion: reduce) { .bar { transition: none; } }
</style>
