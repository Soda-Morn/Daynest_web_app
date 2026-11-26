<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  CircleCheckBig,
  Ellipsis,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-vue-next'
import GoalIcon from '@/components/goal/GoalIcon.vue'
import GoalDialog from '@/components/goal/GoalDialog.vue'
import GoalTimeline from '@/components/goal/GoalTimeline.vue'
import MilestoneDialog from '@/components/goal/MilestoneDialog.vue'
import MilestoneSection from '@/components/goal/MilestoneSection.vue'
import ProgressBar from '@/components/goal/ProgressBar.vue'
import GroupedTaskList from '@/components/task/GroupedTaskList.vue'
import InlineAdd from '@/components/task/InlineAdd.vue'
import PriorityFlag from '@/components/task/PriorityFlag.vue'
import TaskItem from '@/components/task/TaskItem.vue'
import Dropdown from '@/components/ui/Dropdown.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Segmented from '@/components/ui/Segmented.vue'
import { useGoalStore } from '@/stores/goals'
import { useTaskStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import { useGoalActions } from '@/composables/useGoalActions'
import { useIsMobile } from '@/composables/useMediaQuery'
import { diffDays, formatDate, relativeDayLabel } from '@/utils/date'
import { formatMinutes, goalStatusLabel, isGoalOverdue } from '@/utils/goals'
import { compareByDate, compareByOrder, isDone } from '@/utils/task'
import { t } from '@/i18n'

/** A goal's workspace: overview, milestones with their tasks, all action items, timeline and notes. */
const route = useRoute()
const router = useRouter()
const goals = useGoalStore()
const store = useTaskStore()
const ui = useUiStore()
const actions = useGoalActions()
const isMobile = useIsMobile()

const goal = computed(() => goals.goalById.get(String(route.params.id)))
const p = computed(() => (goal.value ? goals.goalProgress(goal.value.id) : null))
const milestones = computed(() => (goal.value ? goals.milestonesOf(goal.value.id) : []))
const overdue = computed(() => !!goal.value && isGoalOverdue(goal.value, p.value, ui.today))
const statusLabel = computed(() => goalStatusLabel(goal.value?.status))

/** The goal's tasks as list instances (recurring tasks: their next open occurrence). */
const items = computed(() => {
  const g = goal.value
  if (!g || !goals.tasksOf(g.id).length) return []
  return store.listInstances(ui.today).filter((i) => i.task.goalId === g.id)
})

const byMilestone = computed(() => {
  const map = new Map()
  for (const i of items.value) {
    const k = goals.milestoneOfTask(i.task)?.id ?? ''
    const arr = map.get(k) ?? []
    arr.push(i)
    map.set(k, arr)
  }
  for (const arr of map.values()) arr.sort(compareByOrder)
  return map
})
const EMPTY = []
const itemsOf = (id) => byMilestone.value.get(id ?? '') ?? EMPTY

/* ---- Tabs (kept in the URL) ---- */
const TAB_KEYS = ['overview', 'milestones', 'tasks', 'timeline', 'notes']
const TABS = computed(() => TAB_KEYS.map((value) => ({ value, label: t(`goals.detail.tabs.${value}`) })))
const tab = computed(() => (TAB_KEYS.includes(route.query.tab) ? route.query.tab : 'overview'))
const setTab = (v) => router.replace({ query: { ...route.query, tab: v === 'overview' ? undefined : v } })

/** Splits a "{n} done"-style message around its number, so the number can be bold in any word order. */
const MARK = '\u0000'
function around(key, n) {
  const [before = '', after = ''] = t(key, { n: MARK, count: n }).split(MARK)
  return { before, after }
}

/* ---- Overview ---- */
const open = computed(() => items.value.filter((i) => !isDone(i.status)))
const nextTask = computed(() => {
  const dated = open.value.filter((i) => i.startDate).sort(compareByDate)
  return dated[0] ?? [...open.value].sort(compareByOrder)[0] ?? null
})
const currentMilestone = computed(() => milestones.value.find((m) => !goals.milestoneProgress(m.id).complete) ?? null)
const upcomingDeadlines = computed(() =>
  milestones.value
    .filter((m) => m.dueDate && !goals.milestoneProgress(m.id).complete)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
    .slice(0, 4),
)
const recentDone = computed(() =>
  items.value
    .filter((i) => i.status === 'completed')
    .sort((a, b) => ((b.completedAt ?? '') > (a.completedAt ?? '') ? 1 : -1))
    .slice(0, 5),
)
const daysLeft = computed(() => (goal.value?.targetDate ? diffDays(ui.today, goal.value.targetDate) : null))
const estimate = computed(() => {
  let est = 0
  let actual = 0
  for (const task of goal.value ? goals.tasksOf(goal.value.id) : []) {
    est += task.estimateMinutes ?? 0
    actual += task.actualMinutes ?? 0
  }
  return { est, actual }
})
const daysText = computed(() =>
  daysLeft.value === null ? { before: '', after: '' } : daysLeft.value < 0 ? around('goals.detail.daysOverdue', -daysLeft.value) : around('goals.detail.daysLeft', daysLeft.value),
)
const fmt = (d) => formatDate(d, { month: 'short', day: 'numeric', year: d.slice(0, 4) !== ui.today.slice(0, 4) ? 'numeric' : undefined })
const msDone = computed(() => milestones.value.filter((m) => goals.milestoneProgress(m.id).complete).length)

/* ---- Action items ---- */
const groups = computed(() => {
  const out = { overdue: [], today: [], upcoming: [], none: [], done: [] }
  for (const i of items.value) {
    if (i.status === 'completed' || i.status === 'cancelled') out.done.push(i)
    else if (!i.startDate) out.none.push(i)
    else if ((i.dueDate ?? i.startDate) < ui.today) out.overdue.push(i)
    else if (i.startDate <= ui.today) out.today.push(i)
    else out.upcoming.push(i)
  }
  return [
    { id: 'overdue', label: t('goals.detail.groups.overdue'), tone: 'late', items: out.overdue.sort(compareByDate) },
    { id: 'today', label: t('common.date.today'), items: out.today.sort(compareByDate) },
    { id: 'upcoming', label: t('goals.detail.groups.upcoming'), items: out.upcoming.sort(compareByDate) },
    { id: 'none', label: t('common.date.noDate'), items: out.none.sort(compareByOrder) },
    { id: 'done', label: t('goals.detail.groups.completed'), items: out.done.sort((a, b) => ((b.completedAt ?? '') > (a.completedAt ?? '') ? 1 : -1)) },
  ]
})
const goalDefaults = computed(() => ({ goalId: goal.value?.id ?? null }))

/* ---- Milestones: collapse state (completed ones start folded on phones) ---- */
const collapsed = ref(new Set())
watch(
  () => goal.value?.id,
  () => {
    collapsed.value = new Set(isMobile.value ? milestones.value.filter((m) => goals.milestoneProgress(m.id).complete).map((m) => m.id) : [])
  },
  { immediate: true },
)
function toggle(id) {
  const next = new Set(collapsed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsed.value = next
}
const allCollapsed = computed(() => milestones.value.length > 0 && milestones.value.every((m) => collapsed.value.has(m.id)))
function toggleAll() {
  collapsed.value = allCollapsed.value ? new Set() : new Set([...milestones.value.map((m) => m.id), ''])
}

const newMilestone = ref('')
function addMilestone() {
  const title = newMilestone.value.trim()
  if (!title || !goal.value) return
  goals.createMilestone(goal.value.id, { title })
  newMilestone.value = ''
}

/* ---- Dialogs ---- */
const editOpen = ref(false)
const msDialog = ref({ open: false, id: null })
const editMilestone = (id = null) => (msDialog.value = { open: true, id })

/* ---- Notes: saved as you type (debounced) and when leaving ---- */
const notes = ref('')
watch(
  () => goal.value?.notes,
  (n) => {
    if (document.activeElement?.id !== 'goal-notes') notes.value = n ?? ''
  },
  { immediate: true },
)
let notesTimer = null
function saveNotes() {
  clearTimeout(notesTimer)
  notesTimer = null
  if (goal.value && notes.value !== goal.value.notes) goals.updateGoal(goal.value.id, { notes: notes.value })
}
function onNotesInput() {
  clearTimeout(notesTimer)
  notesTimer = setTimeout(saveNotes, 600)
}
onBeforeUnmount(() => notesTimer && saveNotes())
</script>

<template>
  <div class="page">
    <div v-if="goal" class="page-inner gd" :style="{ '--c': goal.color || 'var(--primary)' }">
      <RouterLink to="/goals" class="back"><ArrowLeft />{{ t('goals.detail.back') }}</RouterLink>

      <header class="card hero">
        <div class="hero-top">
          <GoalIcon :icon="goal.icon" :color="goal.color" :size="48" />
          <div class="hero-text">
            <h1 class="title">{{ goal.title }}</h1>
            <p class="sub">
              <span class="status" :class="`st-${goal.status}`">{{ statusLabel }}</span>
              <span v-if="goal.category">{{ goal.category }}</span>
              <PriorityFlag :priority="goal.priority" />
              <span v-if="goal.startDate || goal.targetDate" class="dates" :class="{ late: overdue }">
                <CalendarDays />
                <template v-if="goal.startDate">{{ fmt(goal.startDate) }} → </template>{{ goal.targetDate ? fmt(goal.targetDate) : t('goals.detail.noTargetDate') }}
              </span>
            </p>
          </div>
          <div class="hero-actions">
            <button type="button" class="btn btn-secondary btn-sm" @click="editOpen = true"><Pencil /><span class="hide-sm">{{ t('common.actions.edit') }}</span></button>
            <Dropdown placement="bottom-end" :width="200" :label="t('goals.detail.actions')">
              <template #trigger="{ toggle: openMenu }">
                <button type="button" class="icon-btn sm" :aria-label="t('goals.detail.actions')" @click="openMenu"><Ellipsis /></button>
              </template>
              <template #default="{ close }">
                <button v-if="goal.status === 'active' || goal.status === 'paused'" type="button" role="menuitem" class="menu-item" @click="close(); actions.setStatus(goal, 'completed')"><CircleCheckBig />{{ t('goals.detail.markCompleted') }}</button>
                <button v-if="goal.status === 'active'" type="button" role="menuitem" class="menu-item" @click="close(); actions.setStatus(goal, 'paused')"><Pause />{{ t('goals.detail.pause') }}</button>
                <button v-if="goal.status === 'paused' || goal.status === 'completed'" type="button" role="menuitem" class="menu-item" @click="close(); actions.setStatus(goal, 'active')"><Play />{{ goal.status === 'paused' ? t('goals.detail.resume') : t('goals.detail.reopen') }}</button>
                <button v-if="goal.status !== 'archived'" type="button" role="menuitem" class="menu-item" @click="close(); actions.setStatus(goal, 'archived')"><Archive />{{ t('goals.detail.archive') }}</button>
                <button v-else type="button" role="menuitem" class="menu-item" @click="close(); actions.setStatus(goal, 'active')"><RotateCcw />{{ t('goals.detail.restore') }}</button>
                <div class="menu-sep" />
                <button type="button" role="menuitem" class="menu-item danger" @click="close(); actions.removeGoal(goal)"><Trash2 />{{ t('goals.detail.deleteGoal') }}</button>
              </template>
            </Dropdown>
          </div>
        </div>

        <div class="prog">
          <div class="prog-num"><strong>{{ p.percent }}</strong>%</div>
          <div class="prog-body">
            <ProgressBar :percent="p.percent" :color="goal.color" :label="t('goals.progress.named', { title: goal.title, percent: p.percent })" />
            <p class="prog-meta">
              <span>{{ around('goals.detail.done', p.done).before }}<strong>{{ p.done }}</strong>{{ around('goals.detail.done', p.done).after }}</span>
              <span>{{ around('goals.detail.remaining', p.remaining).before }}<strong>{{ p.remaining }}</strong>{{ around('goals.detail.remaining', p.remaining).after }}</span>
              <span v-if="milestones.length">{{ around('goals.detail.milestones', milestones.length).before }}<strong>{{ msDone }}/{{ milestones.length }}</strong>{{ around('goals.detail.milestones', milestones.length).after }}</span>
              <span v-if="daysLeft !== null && goal.status !== 'completed'" :class="{ late: daysLeft < 0 }">
                {{ daysText.before }}<strong>{{ Math.abs(daysLeft) }}</strong>{{ daysText.after }}
              </span>
            </p>
          </div>
        </div>
      </header>

      <div class="tabs"><Segmented :model-value="tab" :options="TABS" :label="t('goals.detail.sections')" @update:model-value="setTab" /></div>

      <!-- Overview -->
      <section v-if="tab === 'overview'" class="ov">
        <div v-if="!milestones.length && !items.length" class="card start">
          <h2 class="h2">{{ t('goals.detail.startTitle') }}</h2>
          <p class="muted">{{ t('goals.detail.startText', { title: goal.title }) }}</p>
          <div class="start-actions">
            <button type="button" class="btn btn-primary" @click="editMilestone()"><Plus />{{ t('goals.detail.addMilestone') }}</button>
          </div>
          <InlineAdd :defaults="goalDefaults" :placeholder="t('goals.detail.firstTaskPlaceholder')" />
        </div>

        <template v-else>
          <div class="ov-grid">
            <div class="card box">
              <h2 class="section-title">{{ t('goals.detail.nextUp') }}</h2>
              <TaskItem v-if="nextTask" :inst="nextTask" :show-goal="false" />
              <p v-else class="muted pad">{{ p.total ? t('goals.detail.allTasksDone') : t('goals.detail.noTasks') }}</p>
            </div>
            <div class="card box">
              <h2 class="section-title">{{ t('goals.detail.currentMilestone') }}</h2>
              <button v-if="currentMilestone" type="button" class="cm" @click="setTab('milestones')">
                <span class="cm-title">{{ currentMilestone.title }}</span>
                <ProgressBar :percent="goals.milestoneProgress(currentMilestone.id).percent" :color="goal.color" />
                <span class="cm-meta">
                  {{ t('goals.progress.tasks', { done: goals.milestoneProgress(currentMilestone.id).done, total: goals.milestoneProgress(currentMilestone.id).total }) }}
                  <template v-if="currentMilestone.dueDate"> · {{ t('goals.detail.dueRelative', { date: relativeDayLabel(currentMilestone.dueDate, ui.today) }) }}</template>
                </span>
              </button>
              <p v-else class="muted pad">{{ milestones.length ? t('goals.detail.allMilestonesComplete') : t('goals.detail.noMilestones') }}</p>
            </div>
          </div>

          <div v-if="goal.description" class="card box">
            <h2 class="section-title">{{ t('goals.dialog.whyItMatters') }}</h2>
            <p class="desc">{{ goal.description }}</p>
          </div>

          <div v-if="upcomingDeadlines.length" class="card box">
            <h2 class="section-title">{{ t('goals.detail.deadlines') }}</h2>
            <ul class="dl">
              <li v-for="m in upcomingDeadlines" :key="m.id">
                <span class="dl-title">{{ m.title }}</span>
                <span class="dl-date" :class="{ late: m.dueDate < ui.today }">{{ relativeDayLabel(m.dueDate, ui.today) }}</span>
              </li>
            </ul>
          </div>

          <div v-if="recentDone.length" class="card box">
            <h2 class="section-title">{{ t('goals.detail.recentlyCompleted') }}</h2>
            <TaskItem v-for="i in recentDone" :key="i.key" :inst="i" :show-goal="false" />
          </div>

          <p v-if="estimate.est || estimate.actual" class="muted time-total">
            {{ t('goals.detail.timeTotals', { estimated: formatMinutes(estimate.est) || '—', spent: formatMinutes(estimate.actual) || '—' }) }}
          </p>
        </template>
      </section>

      <!-- Milestones -->
      <section v-else-if="tab === 'milestones'" class="mss">
        <div v-if="milestones.length" class="mss-tools">
          <button type="button" class="btn btn-ghost btn-sm" @click="toggleAll">{{ allCollapsed ? t('goals.detail.expandAll') : t('goals.detail.collapseAll') }}</button>
        </div>
        <MilestoneSection
          v-for="(m, idx) in milestones"
          :key="m.id"
          :goal="goal"
          :milestone="m"
          :items="itemsOf(m.id)"
          :collapsed="collapsed.has(m.id)"
          :first="idx === 0"
          :last="idx === milestones.length - 1"
          @toggle="toggle(m.id)"
          @edit="editMilestone(m.id)"
        />
        <MilestoneSection
          v-if="itemsOf(null).length || !milestones.length"
          :goal="goal"
          :milestone="null"
          :items="itemsOf(null)"
          :collapsed="collapsed.has('')"
          @toggle="toggle('')"
        />
        <form class="add-ms" @submit.prevent="addMilestone">
          <Plus aria-hidden="true" />
          <input v-model="newMilestone" class="add-ms-input" type="text" maxlength="120" :placeholder="t('goals.detail.newMilestonePlaceholder')" :aria-label="t('goals.detail.newMilestone')" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
          <button v-if="newMilestone.trim()" type="submit" class="btn btn-primary btn-sm">{{ t('common.actions.add') }}</button>
        </form>
      </section>

      <!-- Action items -->
      <section v-else-if="tab === 'tasks'" class="ai">
        <InlineAdd :defaults="goalDefaults" :placeholder="t('goals.milestone.addTaskToGoal')" />
        <GroupedTaskList :groups="groups" :show-goal="false" />
        <EmptyState v-if="!items.length" mood="sleepy" :title="t('goals.detail.noActionItemsTitle')" :text="t('goals.detail.noActionItemsText')" />
      </section>

      <!-- Timeline -->
      <section v-else-if="tab === 'timeline'" class="card box">
        <GoalTimeline :goal="goal" :items="items" @open="(i) => ui.openTask(i)" />
      </section>

      <!-- Notes -->
      <section v-else class="card box">
        <label for="goal-notes" class="section-title">{{ t('goals.detail.notes') }}</label>
        <textarea id="goal-notes" v-model="notes" class="textarea notes" maxlength="20000" :placeholder="t('goals.detail.notesPlaceholder')" @input="onNotesInput" @blur="saveNotes" />
      </section>
    </div>

    <div v-else class="page-inner">
      <EmptyState mood="sad" :title="t('goals.detail.notFoundTitle')" :text="t('goals.detail.notFoundText')">
        <RouterLink to="/goals" class="btn btn-primary">{{ t('goals.detail.backToGoals') }}</RouterLink>
      </EmptyState>
    </div>

    <template v-if="goal">
      <GoalDialog :open="editOpen" :goal-id="goal.id" @close="editOpen = false" />
      <MilestoneDialog :open="msDialog.open" :goal-id="goal.id" :milestone-id="msDialog.id" @close="msDialog = { open: false, id: null }" />
    </template>
  </div>
</template>

<style scoped>
.gd { display: grid; gap: var(--space-4); }
.back { display: inline-flex; align-items: center; gap: 6px; justify-self: start; font-size: var(--text-sm); color: var(--text-2); font-weight: var(--weight-medium); }
.back:hover { color: var(--text); }
.back svg { width: 16px; height: 16px; }

.hero { position: relative; display: grid; gap: var(--space-4); padding: var(--space-5); overflow: hidden; }
.hero::before { content: ''; position: absolute; inset: 0 0 auto; height: 5px; background: var(--c); }
.hero-top { display: flex; align-items: flex-start; gap: var(--space-4); min-width: 0; }
.hero-text { flex: 1; min-width: 0; display: grid; gap: 4px; }
.title { font-size: var(--text-2xl); font-weight: var(--weight-bold); letter-spacing: -0.02em; line-height: 1.2; overflow-wrap: anywhere; }
html:lang(km) .hero .title { line-height: 1.5; }
.sub { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-size: var(--text-sm); color: var(--text-3); }
.status { padding: 1px 8px; border-radius: var(--radius-full); background: var(--surface-sunken); font-size: var(--text-xs); font-weight: var(--weight-semibold); }
.st-active { background: var(--primary-soft); color: var(--primary-text); }
.st-completed { background: color-mix(in srgb, var(--success) 22%, var(--surface)); color: var(--success-text); }
.dates { display: inline-flex; align-items: center; gap: 4px; }
.dates svg { width: 14px; height: 14px; }
.late { color: var(--overdue); font-weight: var(--weight-semibold); }
.hero-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }

.prog { display: flex; align-items: center; gap: var(--space-4); }
.prog-num { font-size: var(--text-sm); color: var(--text-3); white-space: nowrap; }
.prog-num strong { font-size: 2rem; line-height: 1; color: var(--text); font-weight: var(--weight-bold); font-variant-numeric: tabular-nums; }
.prog-body { flex: 1; min-width: 0; display: grid; gap: 8px; }
.prog-meta { display: flex; flex-wrap: wrap; gap: 2px 16px; font-size: var(--text-sm); color: var(--text-3); }
.prog-meta strong { color: var(--text); font-weight: var(--weight-semibold); font-variant-numeric: tabular-nums; }
.prog-meta .late strong { color: inherit; }

.tabs { overflow-x: auto; scrollbar-width: none; }
.tabs::-webkit-scrollbar { display: none; }

.ov, .mss, .ai { display: grid; gap: var(--space-3); }
.ov-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.box { display: grid; gap: var(--space-2); padding: var(--space-4); align-content: start; }
.box :deep(.task) { border-bottom: 0; padding-left: var(--space-1); padding-right: 0; }
.muted { color: var(--text-3); font-size: var(--text-sm); }
.pad { padding: var(--space-2) 0; }
.desc { white-space: pre-line; color: var(--text-2); }
.start { display: grid; gap: var(--space-3); padding: var(--space-5); }
.h2 { font-size: var(--text-lg); font-weight: var(--weight-semibold); }
.start-actions { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.cm { display: grid; gap: 6px; padding: var(--space-2); margin: 0 calc(var(--space-2) * -1); border: 0; border-radius: var(--radius); background: none; text-align: left; color: inherit; }
.cm:hover { background: var(--surface-hover); }
.cm-title { font-weight: var(--weight-semibold); }
.cm-meta { font-size: var(--text-xs); color: var(--text-3); }
.dl { display: grid; gap: 6px; }
.dl li { display: flex; justify-content: space-between; gap: var(--space-3); font-size: var(--text-sm); }
.dl-title { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dl-date { color: var(--text-3); flex-shrink: 0; }
.time-total { text-align: right; }

.mss-tools { display: flex; justify-content: flex-end; }
.add-ms {
  display: flex; align-items: center; gap: var(--space-3); height: 48px; padding: 0 var(--space-3) 0 var(--space-4);
  border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); color: var(--primary);
}
.add-ms:focus-within { border-style: solid; border-color: var(--primary); background: var(--surface); }
.add-ms > svg { width: 18px; height: 18px; flex-shrink: 0; }
.add-ms-input { flex: 1; min-width: 0; height: 100%; border: 0; background: transparent; outline: none; font-size: var(--text-md); color: var(--text); }

.notes { min-height: 280px; margin-top: var(--space-2); }

@media (max-width: 640px) {
  .hero { padding: var(--space-4); }
  .hero-top { gap: var(--space-3); }
  .title { font-size: var(--text-xl); }
  .hide-sm { display: none; }
  .ov-grid { grid-template-columns: 1fr; }
  .prog-num strong { font-size: 1.6rem; }
  .add-ms-input { font-size: 16px; }
}
</style>
