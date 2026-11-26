<script setup>
import { computed } from 'vue'
import { ArrowRight, Flame } from 'lucide-vue-next'
import GoalIcon from '@/components/goal/GoalIcon.vue'
import ProgressBar from '@/components/goal/ProgressBar.vue'
import { useGoalStore } from '@/stores/goals'
import TaskItem from '@/components/task/TaskItem.vue'
import InlineAdd from '@/components/task/InlineAdd.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SunnyMascot from '@/components/brand/SunnyMascot.vue'
import { MOTIVATION_COUNT } from '@/constants'
import { t } from '@/i18n'
import { useTaskStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import { useSettingsStore } from '@/stores/settings'
import { useStats } from '@/composables/useStats'
import { useReorder } from '@/composables/useReorder'
import { useToast } from '@/composables/useToast'
import { addDays, formatDate, relativeDayLabel } from '@/utils/date'
import { compareByOrder, isDone } from '@/utils/task'

const store = useTaskStore()
const ui = useUiStore()
const settings = useSettingsStore()
const stats = useStats()
const toast = useToast()

const greeting = computed(() => {
  const h = ui.now.getHours()
  const part = h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'
  const name = settings.settings.userName.trim().split(/\s+/)[0]
  return name ? t(`today.greeting.${part}Name`, { name }) : t(`today.greeting.${part}`)
})
const motivation = computed(() => {
  const n = +ui.today.replace(/-/g, '')
  return t(`today.motivation.${n % MOTIVATION_COUNT}`)
})

/** Splits a message around one {slot} so the number can be styled (word order differs per language). */
const around = (key, slot, params) => t(key, params).split(`{${slot}}`)

/**
 * Everything on today's date (across all calendars): open tasks first, timed
 * tasks in clock order, then tasks without a time in the user's manual order.
 */
function compareByTime(a, b) {
  const da = isDone(a.status) ? 1 : 0
  const db = isDone(b.status) ? 1 : 0
  if (da !== db) return da - db
  if (a.startTime && b.startTime) {
    if (a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1
    if ((a.endTime ?? '') !== (b.endTime ?? '')) return (a.endTime ?? '') < (b.endTime ?? '') ? -1 : 1
  } else if (!!a.startTime !== !!b.startTime) return a.startTime ? -1 : 1
  return compareByOrder(a, b)
}
const todayItems = computed(() => [...(store.dayMap(ui.today, ui.today).get(ui.today) ?? [])].sort(compareByTime))

const overdue = computed(() => store.overdueInstances(ui.today))

const total = computed(() => todayItems.value.filter((i) => i.status !== 'cancelled').length)
const completed = computed(() => todayItems.value.filter((i) => i.status === 'completed').length)

const { ordered, dragKey, grab, nudge } = useReorder(todayItems, (list) => store.reorder(list))

function moveOverdueToToday() {
  const snap = new Map()
  for (const i of overdue.value) {
    const s = store.moveInstance(i, ui.today)
    for (const [k, v] of s) if (!snap.has(k)) snap.set(k, v)
  }
  toast.undoable(t('today.overdue.moved', { count: snap.size }), () => store.restore(snap))
}

/** Sunny follows the day: cheers when all is done, dozes late at night. */
const allDone = computed(() => total.value > 0 && completed.value === total.value)
const sunnyMood = computed(() => {
  const h = ui.now.getHours()
  if (allDone.value) return 'happy'
  if (h >= 22 || h < 5) return 'sleepy'
  if (overdue.value.length) return 'curious'
  return 'idle'
})

/* ---- Goals: progress of active goals and milestone deadlines in the next two weeks ---- */
const goals = useGoalStore()
const activeGoals = computed(() =>
  goals.goals
    .filter((g) => g.status === 'active')
    .sort((a, b) => (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999'))
    .slice(0, 4),
)
const milestoneDeadlines = computed(() => {
  const until = addDays(ui.today, 14)
  const out = []
  for (const m of goals.milestones) {
    if (!m.dueDate || m.dueDate > until) continue
    const g = goals.goalById.get(m.goalId)
    if (!g || g.status !== 'active' || goals.milestoneProgress(m.id).complete) continue
    out.push({ m, g })
  }
  return out.sort((a, b) => (a.m.dueDate < b.m.dueDate ? -1 : 1)).slice(0, 5)
})
const nextDeadline = (goalId) => goals.milestonesOf(goalId).find((m) => m.dueDate && !goals.milestoneProgress(m.id).complete)

const addDefaults = computed(() => ({ startDate: ui.today }))
const maxBar = computed(() => Math.max(1, ...stats.week.value.counts))
</script>

<template>
  <div class="page">
    <div class="page-inner today">
      <header class="head">
        <div class="head-text">
          <p class="date">{{ formatDate(ui.today, { weekday: 'long', month: 'long', day: 'numeric' }) }}</p>
          <h1 class="greet display">{{ greeting }}</h1>
          <p class="motto">{{ motivation }}</p>
        </div>
        <div class="head-sunny" :title="allDone ? t('today.sunny.proud') : t('today.sunny.hi')"><SunnyMascot :mood="sunnyMood" /></div>
        <div class="progress">
          <p class="p-text">{{ around('today.progress.text', 'done', { total })[0] }}<strong>{{ completed }}</strong>{{ around('today.progress.text', 'done', { total })[1] }}</p>
          <div
            class="bar-track"
            role="progressbar"
            :aria-valuenow="completed"
            aria-valuemin="0"
            :aria-valuemax="total"
            :aria-label="t('ui.progress.tasksCompleted', { done: completed, total })"
          >
            <span class="bar-fill" :style="{ transform: `scaleX(${total ? completed / total : 0})` }" />
          </div>
        </div>
      </header>

      <dl class="ledger" :aria-label="t('today.ledger.label')">
        <div><dt>{{ t('today.ledger.planned') }}</dt><dd>{{ total }}</dd></div>
        <div><dt>{{ t('today.ledger.done') }}</dt><dd>{{ completed }}</dd></div>
        <div><dt>{{ t('today.ledger.left') }}</dt><dd>{{ total - completed }}</dd></div>
        <div :class="{ warn: overdue.length }"><dt>{{ t('today.ledger.overdue') }}</dt><dd>{{ overdue.length }}</dd></div>
      </dl>

      <section v-if="overdue.length" class="block">
        <div class="block-head">
          <h2 class="b-title late">{{ t('today.overdue.title') }}</h2>
          <span class="count">{{ overdue.length }}</span>
          <button type="button" class="btn btn-soft btn-sm" @click="moveOverdueToToday">{{ t('today.overdue.moveAll') }}<ArrowRight /></button>
        </div>
        <div class="list">
          <TaskItem v-for="i in overdue.slice(0, 20)" :key="i.key" :inst="i" />
        </div>
        <RouterLink v-if="overdue.length > 20" to="/tasks?filter=overdue" class="see-all">{{ t('today.overdue.seeAll', { count: overdue.length }) }}</RouterLink>
      </section>

      <section class="block">
        <div class="block-head">
          <h2 class="b-title">{{ t('common.date.today') }}</h2>
          <span class="count">{{ todayItems.length }}</span>
        </div>
        <InlineAdd class="add-top" :defaults="addDefaults" :placeholder="t('today.add.placeholder')" />
        <TransitionGroup tag="div" name="list" class="list">
          <!-- Timed tasks follow the clock; only tasks without a time can be dragged into order. -->
          <TaskItem
            v-for="i in ordered"
            :key="i.key"
            :inst="i"
            :show-date="false"
            :reorderable="!i.startTime"
            :dragging="dragKey === i.key"
            @grab="(e) => grab(e, i.key)"
            @nudge="(d) => nudge(i.key, d)"
          />
        </TransitionGroup>
        <Transition name="cheer">
          <div v-if="allDone" class="all-done" role="status">
            <div class="ad-sunny"><SunnyMascot mood="happy" /></div>
            <div>
              <p class="ad-title">{{ t('today.allDone.title') }}</p>
              <p class="ad-text">{{ t('today.allDone.text') }}</p>
            </div>
          </div>
        </Transition>
        <EmptyState v-if="!todayItems.length" mood="happy" :title="t('today.empty.title')" :text="t('today.empty.text')" />
      </section>

      <section v-if="activeGoals.length" class="block" aria-labelledby="today-goals">
        <div class="block-head">
          <h2 id="today-goals" class="b-title">{{ t('today.goals.title') }}</h2>
          <RouterLink to="/goals" class="all-goals">{{ t('today.goals.all') }}<ArrowRight /></RouterLink>
        </div>
        <div class="goal-list">
          <RouterLink v-for="g in activeGoals" :key="g.id" :to="`/goals/${g.id}`" class="goal-row">
            <GoalIcon :icon="g.icon" :color="g.color" :size="32" />
            <span class="gr-body">
              <span class="gr-title">{{ g.title }}</span>
              <ProgressBar :percent="goals.goalProgress(g.id).percent" :color="g.color" :label="t('today.goals.progressLabel', { title: g.title, percent: goals.goalProgress(g.id).percent })" />
              <span v-if="nextDeadline(g.id)" class="gr-meta" :class="{ late: nextDeadline(g.id).dueDate < ui.today }">
                {{ t('today.goals.next', { title: nextDeadline(g.id).title, when: relativeDayLabel(nextDeadline(g.id).dueDate, ui.today) }) }}
              </span>
            </span>
            <span class="gr-pct">{{ goals.goalProgress(g.id).percent }}%</span>
          </RouterLink>
        </div>
        <div v-if="milestoneDeadlines.length" class="ms-due">
          <p class="ms-due-title">{{ t('today.goals.milestoneDeadlines') }}</p>
          <RouterLink v-for="d in milestoneDeadlines" :key="d.m.id" :to="`/goals/${d.g.id}?tab=milestones`" class="ms-due-row">
            <span class="dot" :style="{ '--c': d.g.color || 'var(--primary)' }" />
            <span class="mdr-title">{{ d.m.title }} <span class="mdr-goal">· {{ d.g.title }}</span></span>
            <span class="mdr-date" :class="{ late: d.m.dueDate < ui.today }">{{ relativeDayLabel(d.m.dueDate, ui.today) }}</span>
          </RouterLink>
        </div>
      </section>

      <section class="block" :aria-label="t('common.date.thisWeek')">
        <div class="block-head">
          <h2 class="b-title">{{ t('common.date.thisWeek') }}</h2>
          <span v-if="stats.streak.value" class="streak" :title="t('today.week.streak', { count: stats.streak.value })"><Flame />{{ t('today.week.streak', { count: stats.streak.value }) }}</span>
        </div>
        <div class="week-body">
          <div class="bars" role="img" :aria-label="t('today.week.chartLabel', { counts: stats.week.value.counts.join(', ') })">
            <div v-for="(c, idx) in stats.week.value.counts" :key="idx" class="bar-col">
              <span class="bar" :class="{ today: stats.week.value.days[idx] === ui.today }" :style="{ transform: `scaleY(${Math.max(0.04, c / maxBar)})` }" />
              <span class="bar-lbl">{{ formatDate(stats.week.value.days[idx], { weekday: 'narrow' }) }}</span>
            </div>
          </div>
          <p class="ins-nums">
            <span>{{ around('today.week.doneThisWeek', 'n')[0] }}<strong>{{ stats.week.value.total }}</strong>{{ around('today.week.doneThisWeek', 'n')[1] }}</span>
            <span>{{ around('today.week.lastWeek', 'n')[0] }}<strong>{{ stats.week.value.lastWeek }}</strong>{{ around('today.week.lastWeek', 'n')[1] }}</span>
            <span>{{ around('today.week.thisMonth', 'n')[0] }}<strong>{{ stats.month.value.total }}</strong>{{ around('today.week.thisMonth', 'n')[1] }}</span>
          </p>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.today { display: grid; gap: var(--space-8); }
.head { display: flex; align-items: flex-end; gap: var(--space-8); padding-top: var(--space-2); }
.head-text { flex: 1; min-width: 0; }
.date { font-size: var(--text-xs); font-weight: var(--weight-semibold); color: var(--primary-text); text-transform: uppercase; letter-spacing: 0.08em; }
.greet { font-size: var(--text-3xl); line-height: 1.15; margin: 6px 0 4px; color: var(--brand-ink); }
html:lang(km) .greet { line-height: 1.5; }
.motto { color: var(--text-2); }
.progress { width: 180px; display: grid; gap: 8px; padding-bottom: 4px; }
.p-text { font-size: var(--text-sm); color: var(--text-3); text-align: right; }
.ledger > div { min-width: 0; }
.ledger dt { overflow-wrap: anywhere; }
.block-head { flex-wrap: wrap; }
.p-text strong { color: var(--text); font-weight: var(--weight-semibold); }
.bar-track { height: 6px; border-radius: 3px; background: var(--surface-sunken); overflow: hidden; }
.bar-fill { display: block; height: 100%; background: var(--primary); transform-origin: left; transition: transform var(--dur-slow) var(--ease-out); }
.head-sunny { width: 78px; flex-shrink: 0; align-self: center; }

/* "All done" card: still drawing + one-time pop (no running animation). */
.all-done {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  margin-top: var(--space-2);
  padding: var(--space-3) var(--space-5) var(--space-3) var(--space-3);
  border-radius: var(--radius-lg);
  background: linear-gradient(120deg, color-mix(in srgb, var(--yellow) 22%, var(--surface)), color-mix(in srgb, var(--lavender) 55%, var(--surface)));
  border: 1px solid color-mix(in srgb, var(--yellow) 35%, var(--border));
}
.ad-sunny { width: 72px; flex-shrink: 0; }
.ad-title { font-weight: var(--weight-bold); font-size: var(--text-md); }
.ad-text { font-size: var(--text-sm); color: var(--text-2); }
.cheer-enter-active { animation: cheer-in 600ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.cheer-enter-active .ad-sunny { animation: cheer-hop 700ms cubic-bezier(0.34, 1.56, 0.64, 1) 150ms both; }
.cheer-leave-active { transition: opacity var(--dur) var(--ease); }
.cheer-leave-to { opacity: 0; }
@keyframes cheer-in { from { opacity: 0; transform: translateY(8px) scale(0.97); } to { opacity: 1; transform: none; } }
@keyframes cheer-hop { 0% { transform: translateY(12px) scale(0.6); } 50% { transform: translateY(-8px) scale(1.06); } 100% { transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .cheer-enter-active, .cheer-enter-active .ad-sunny { animation: none; }
}


.block { display: grid; gap: var(--space-2); }
.block-head { display: flex; align-items: baseline; gap: var(--space-2); padding: 0 var(--space-1) var(--space-1); }
.b-title { font-size: var(--text-md); font-weight: var(--weight-semibold); }
.late { color: var(--overdue); }
.block-head .btn, .block-head .streak { margin-left: auto; align-self: center; }
.count { font-size: var(--text-sm); color: var(--text-3); }
.list { position: relative; display: grid; }
.add-top { margin-top: 0; margin-bottom: var(--space-1); }
.see-all { font-size: var(--text-sm); color: var(--primary-text); padding: var(--space-2) var(--space-4); }
.all-goals { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; align-self: center; font-size: var(--text-sm); color: var(--primary-text); font-weight: var(--weight-medium); }
.all-goals svg { width: 14px; height: 14px; }
.goal-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-2); }
.goal-row {
  display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3);
  border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); color: inherit;
  transition: box-shadow var(--dur-fast) var(--ease);
}
.goal-row:hover { box-shadow: var(--shadow-sm); }
.gr-body { flex: 1; min-width: 0; display: grid; gap: 6px; }
.gr-title { font-weight: var(--weight-semibold); font-size: var(--text-sm); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.gr-meta { font-size: var(--text-xs); color: var(--text-3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.gr-pct { font-weight: var(--weight-bold); font-variant-numeric: tabular-nums; }
.ms-due { display: grid; gap: 2px; margin-top: var(--space-2); }
.ms-due-title { padding: 0 var(--space-1) 4px; font-size: var(--text-xs); color: var(--text-3); font-weight: var(--weight-semibold); text-transform: uppercase; letter-spacing: 0.05em; }
.ms-due-row { display: flex; align-items: center; gap: var(--space-2); padding: 6px var(--space-2); border-radius: var(--radius-sm); color: inherit; font-size: var(--text-sm); }
.ms-due-row:hover { background: var(--surface-hover); }
.ms-due-row .dot { width: 8px; height: 8px; }
.mdr-title { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.mdr-goal { color: var(--text-3); }
.mdr-date { flex-shrink: 0; color: var(--text-3); }
.late { color: var(--overdue); }
.week-body { display: grid; gap: var(--space-4); padding: var(--space-4) var(--space-5) var(--space-5); background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); }
.streak { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--accent-text); }
.streak svg { width: 15px; height: 15px; }
.bars { display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--space-3); height: 84px; align-items: end; }
.bar-col { display: grid; grid-template-rows: 1fr auto; justify-items: center; gap: 6px; height: 100%; }
.bar { width: 100%; max-width: 28px; height: 100%; border-radius: 4px; background: var(--primary-soft); transform-origin: bottom; transition: transform var(--dur-slow) var(--ease-out); }
.bar.today { background: var(--primary); }
.bar-lbl { font-size: 11px; color: var(--text-3); font-weight: var(--weight-medium); }
.ins-nums { display: flex; gap: var(--space-5); flex-wrap: wrap; font-size: var(--text-sm); color: var(--text-3); }
.ins-nums strong { color: var(--text); font-weight: var(--weight-semibold); }

@media (max-width: 767px) {
  .today { gap: var(--space-6); }
  .head { position: relative; flex-direction: column; align-items: stretch; gap: var(--space-4); }
  .head-sunny { position: absolute; top: 0; right: 0; width: 60px; }
  .head-text { padding-right: 64px; }
  .progress { width: auto; }
  .p-text { text-align: left; }
  .greet { font-size: 1.75rem; }
}
</style>
