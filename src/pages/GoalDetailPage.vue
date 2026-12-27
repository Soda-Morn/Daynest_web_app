<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Archive, ArrowLeft, CalendarDays, ChevronRight, CircleCheckBig, Ellipsis, Pause, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-vue-next'
import GoalDialog from '@/components/goal/GoalDialog.vue'
import GoalIcon from '@/components/goal/GoalIcon.vue'
import GoalRing from '@/components/goal/GoalRing.vue'
import MilestoneDialog from '@/components/goal/MilestoneDialog.vue'
import MilestoneSection from '@/components/goal/MilestoneSection.vue'
import InlineAdd from '@/components/task/InlineAdd.vue'
import TaskItem from '@/components/task/TaskItem.vue'
import Dropdown from '@/components/ui/Dropdown.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useGoalStore } from '@/stores/goals'
import { useTaskStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import { useGoalActions } from '@/composables/useGoalActions'
import { diffDays, formatDate } from '@/utils/date'
import { goalStatusLabel, isGoalOverdue, pickNextTask } from '@/utils/goals'
import { compareByDate, compareByOrder, isDone } from '@/utils/task'
import { t } from '@/i18n'

/**
 * A goal on one page, top to bottom in the order you need it: where you are
 * (progress), what to do now (next task), the plan (steps with their tasks),
 * and notes tucked away at the end.
 */
const route = useRoute()
const goals = useGoalStore()
const store = useTaskStore()
const ui = useUiStore()
const actions = useGoalActions()

const goal = computed(() => goals.goalById.get(String(route.params.id)))
const p = computed(() => (goal.value ? goals.goalProgress(goal.value.id) : null))
const milestones = computed(() => (goal.value ? goals.milestonesOf(goal.value.id) : []))
const overdue = computed(() => !!goal.value && isGoalOverdue(goal.value, p.value, ui.today))
const unfinished = computed(() => goal.value?.status === 'active' || goal.value?.status === 'paused')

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

const nextTask = computed(() => (unfinished.value ? pickNextTask(items.value) : null))
const msDone = computed(() => milestones.value.filter((m) => goals.milestoneProgress(m.id).complete).length)
/** Every task done but the goal not marked yet: offer to celebrate. */
const celebrate = computed(() => unfinished.value && p.value.total > 0 && p.value.complete)
const isEmpty = computed(() => !milestones.value.length && !items.value.length)

const fmt = (d) => formatDate(d, { month: 'short', day: 'numeric', year: d.slice(0, 4) !== ui.today.slice(0, 4) ? 'numeric' : undefined })
const when = computed(() => {
  const g = goal.value
  if (!g?.targetDate || g.status === 'completed') return ''
  const n = diffDays(ui.today, g.targetDate)
  return n < 0 ? t('goals.detail.daysOverdue', { n: -n, count: -n }) : t('goals.detail.daysLeft', { n, count: n })
})

/* ---- Steps: finished ones start folded so the current step is easy to find ---- */
const collapsed = ref(new Set())
watch(
  () => goal.value?.id,
  () => (collapsed.value = new Set(milestones.value.filter((m) => goals.milestoneProgress(m.id).complete).map((m) => m.id))),
  { immediate: true },
)
function toggle(id) {
  const next = new Set(collapsed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsed.value = next
}

/** No milestones: one dated list, open tasks first (soonest first), finished ones last. */
const schedule = computed(() => [...items.value.filter((i) => !isDone(i.status)).sort(compareByDate), ...items.value.filter((i) => isDone(i.status))])
const goalDefaults = computed(() => ({ goalId: goal.value?.id ?? null }))
/** Milestones are optional: the add box stays hidden until asked for. */
const showMsForm = ref(false)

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

/* ---- Notes: folded unless there are some; saved as you type (debounced) and when leaving ---- */
const notes = ref('')
const notesOpen = ref(false)
watch(
  () => goal.value?.id,
  () => (notesOpen.value = !!goal.value?.notes),
  { immediate: true },
)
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

      <!-- Where you are -->
      <header class="card hero">
        <div class="hero-top">
          <GoalRing :percent="p.percent" :color="goal.color" :size="88" :stroke="8" show-percent :label="t('goals.progress.named', { title: goal.title, percent: p.percent })" />
          <div class="hero-text">
            <h1 class="title"><GoalIcon :icon="goal.icon" :color="goal.color" :size="28" class="title-ic" />{{ goal.title }}</h1>
            <p class="sub">
              <span v-if="goal.status !== 'active'" class="status" :class="`st-${goal.status}`">{{ goalStatusLabel(goal.status) }}</span>
              <span v-if="p.total">{{ t('goals.progress.tasks', { done: p.done, total: p.total }) }}</span>
              <span v-if="goal.startDate || goal.targetDate" class="dates">
                <CalendarDays aria-hidden="true" /><template v-if="goal.startDate">{{ fmt(goal.startDate) }} → </template>{{ goal.targetDate ? fmt(goal.targetDate) : t('goals.detail.noTargetDate') }}
              </span>
              <span v-if="when" class="chip" :class="{ late: overdue }">{{ when }}</span>
            </p>
            <p v-if="goal.description" class="why">{{ goal.description }}</p>
          </div>
          <div class="hero-actions">
            <button type="button" class="icon-btn sm" :aria-label="t('common.actions.edit')" :title="t('common.actions.edit')" @click="editOpen = true"><Pencil /></button>
            <Dropdown placement="bottom-end" :width="200" :label="t('goals.detail.actions')">
              <template #trigger="{ toggle: openMenu }">
                <button type="button" class="icon-btn sm" :aria-label="t('goals.detail.actions')" @click="openMenu"><Ellipsis /></button>
              </template>
              <template #default="{ close }">
                <button v-if="unfinished" type="button" role="menuitem" class="menu-item" @click="close(); actions.setStatus(goal, 'completed')"><CircleCheckBig />{{ t('goals.detail.markCompleted') }}</button>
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

        <div v-if="celebrate" class="celebrate" role="status">
          <span class="party" aria-hidden="true">🎉</span>
          <span class="celebrate-text">{{ t('goals.detail.celebrate') }}</span>
          <button type="button" class="btn btn-primary btn-sm" @click="actions.setStatus(goal, 'completed')"><CircleCheckBig />{{ t('goals.detail.markCompleted') }}</button>
        </div>
      </header>

      <!-- What to do now -->
      <section v-if="nextTask" class="card next" aria-labelledby="next-h">
        <h2 id="next-h" class="section-title">{{ t('goals.detail.nextUp') }}</h2>
        <TaskItem :inst="nextTask" :show-goal="false" />
      </section>

      <!-- The plan -->
      <section v-if="!milestones.length" class="steps" aria-labelledby="steps-h">
        <div class="steps-head">
          <h2 id="steps-h" class="h2">{{ t('goals.detail.schedule') }}</h2>
        </div>
        <p v-if="isEmpty" class="hint">{{ t('goals.detail.startText', { title: goal.title }) }}</p>
        <div class="card sched">
          <TaskItem v-for="i in schedule" :key="i.key" :inst="i" :show-goal="false" />
          <InlineAdd :defaults="goalDefaults" :placeholder="t('goals.milestone.addTaskToGoal')" class="sched-add" />
        </div>
        <form v-if="showMsForm" class="add-ms" @submit.prevent="addMilestone">
          <Plus aria-hidden="true" />
          <input v-model="newMilestone" class="add-ms-input" type="text" maxlength="120" :placeholder="t('goals.detail.newMilestonePlaceholder')" :aria-label="t('goals.detail.newMilestone')" autocomplete="off" data-autofocus data-1p-ignore data-lpignore="true" data-form-type="other" />
          <button v-if="newMilestone.trim()" type="submit" class="btn btn-primary btn-sm">{{ t('common.actions.add') }}</button>
        </form>
        <button v-else type="button" class="btn btn-ghost btn-sm ms-link" @click="showMsForm = true"><Plus />{{ t('goals.detail.groupIntoMilestones') }}</button>
      </section>

      <section v-else class="steps" aria-labelledby="steps-h">
        <div class="steps-head">
          <h2 id="steps-h" class="h2">{{ t('goals.detail.steps') }}</h2>
          <span class="steps-count">{{ t('goals.milestone.doneCount', { done: msDone, total: milestones.length }) }}</span>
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
        <MilestoneSection v-if="itemsOf(null).length" :goal="goal" :milestone="null" :items="itemsOf(null)" :collapsed="collapsed.has('')" @toggle="toggle('')" />
        <form class="add-ms" @submit.prevent="addMilestone">
          <Plus aria-hidden="true" />
          <input v-model="newMilestone" class="add-ms-input" type="text" maxlength="120" :placeholder="t('goals.detail.newMilestonePlaceholder')" :aria-label="t('goals.detail.newMilestone')" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
          <button v-if="newMilestone.trim()" type="submit" class="btn btn-primary btn-sm">{{ t('common.actions.add') }}</button>
        </form>
      </section>

      <!-- Notes, out of the way -->
      <section class="card notes-card">
        <button type="button" class="notes-toggle" :aria-expanded="notesOpen" aria-controls="goal-notes-body" @click="notesOpen = !notesOpen">
          <ChevronRight class="chev" :class="{ open: notesOpen }" aria-hidden="true" />
          <span class="section-title">{{ t('goals.detail.notes') }}</span>
        </button>
        <div v-show="notesOpen" id="goal-notes-body">
          <textarea id="goal-notes" v-model="notes" class="textarea notes" maxlength="20000" :aria-label="t('goals.detail.notes')" :placeholder="t('goals.detail.notesPlaceholder')" @input="onNotesInput" @blur="saveNotes" />
        </div>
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

.hero {
  display: grid; gap: var(--space-4); padding: var(--space-5);
  background: linear-gradient(150deg, color-mix(in srgb, var(--c) 12%, var(--surface)) 0%, var(--surface) 60%);
}
.hero-top { display: flex; align-items: center; gap: var(--space-5); min-width: 0; }
.hero-text { flex: 1; min-width: 0; display: grid; gap: 6px; }
.title { display: flex; align-items: center; gap: 10px; font-size: var(--text-2xl); font-weight: var(--weight-bold); letter-spacing: -0.02em; line-height: 1.2; overflow-wrap: anywhere; }
.title-ic { flex-shrink: 0; }
html:lang(km) .hero .title { line-height: 1.5; }
.sub { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; font-size: var(--text-sm); color: var(--text-3); font-variant-numeric: tabular-nums; }
.status { padding: 1px 8px; border-radius: var(--radius-full); background: var(--surface-sunken); font-size: var(--text-xs); font-weight: var(--weight-semibold); }
.st-completed { background: color-mix(in srgb, var(--success) 22%, var(--surface)); color: var(--success-text); }
.dates { display: inline-flex; align-items: center; gap: 4px; }
.dates svg { width: 14px; height: 14px; }
.chip { padding: 1px 9px; border-radius: var(--radius-full); background: color-mix(in srgb, var(--c) 16%, var(--surface)); color: color-mix(in srgb, var(--c), var(--chip-ink) var(--chip-ink-mix)); font-size: var(--text-xs); font-weight: var(--weight-semibold); }
.chip.late { background: color-mix(in srgb, var(--overdue) 14%, var(--surface)); color: var(--overdue); }
.why { padding-left: var(--space-3); border-left: 3px solid color-mix(in srgb, var(--c) 45%, transparent); color: var(--text-2); font-size: var(--text-sm); white-space: pre-line; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
.hero-actions { display: flex; align-items: center; gap: 2px; align-self: flex-start; flex-shrink: 0; }

.celebrate {
  display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; padding: var(--space-3) var(--space-4);
  border-radius: var(--radius); background: color-mix(in srgb, var(--success) 16%, var(--surface)); color: var(--success-text); font-weight: var(--weight-semibold);
  animation: pop-in 480ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
}
.party { font-size: 1.4rem; }
.celebrate-text { flex: 1; min-width: 160px; }
@keyframes pop-in { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: none; } }

.next { display: grid; gap: var(--space-1); padding: var(--space-3) var(--space-4); border-left: 4px solid var(--c); }
.next :deep(.task) { border-bottom: 0; padding-left: 0; padding-right: 0; }

.steps { display: grid; gap: var(--space-3); }
.steps-head { display: flex; align-items: baseline; gap: var(--space-3); padding: 0 var(--space-1); }
.h2 { font-size: var(--text-lg); font-weight: var(--weight-semibold); }
.steps-count { font-size: var(--text-sm); color: var(--text-3); font-variant-numeric: tabular-nums; }
.hint { padding: 0 var(--space-1); color: var(--text-3); font-size: var(--text-sm); }
.add-ms {
  display: flex; align-items: center; gap: var(--space-3); height: 48px; padding: 0 var(--space-3) 0 var(--space-4);
  border: 2px dashed var(--border-strong); border-radius: var(--radius-lg); color: var(--primary);
  transition: border-color var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
}
.add-ms:hover { border-color: color-mix(in srgb, var(--primary) 50%, var(--border-strong)); }
.add-ms:focus-within { border-style: solid; border-color: var(--primary); background: var(--surface); }
.add-ms > svg { width: 18px; height: 18px; flex-shrink: 0; }
.add-ms-input { flex: 1; min-width: 0; height: 100%; border: 0; background: transparent; outline: none; font-size: var(--text-md); color: var(--text); }

.sched { display: grid; padding: var(--space-2) var(--space-3) var(--space-3); }
.sched-add { margin-top: var(--space-2); }
.ms-link { justify-self: start; color: var(--text-3); }
.ms-link svg { width: 15px; height: 15px; }

.notes-card { padding: var(--space-2) var(--space-3); }
.notes-toggle { display: flex; align-items: center; gap: 6px; width: 100%; padding: var(--space-2) var(--space-1); border: 0; background: none; text-align: left; }
.notes-toggle:hover .section-title { color: var(--text); }
.chev { width: 16px; height: 16px; color: var(--text-3); transition: transform var(--dur-fast) var(--ease); }
.chev.open { transform: rotate(90deg); }
.notes { min-height: 200px; margin: var(--space-1) 0 var(--space-2); }

@media (max-width: 640px) {
  .hero { padding: var(--space-4); }
  .hero-top { flex-wrap: wrap; gap: var(--space-3); }
  .hero-text { order: 3; flex-basis: 100%; }
  .hero-actions { margin-left: auto; }
  .title { font-size: var(--text-xl); }
  .add-ms-input { font-size: 16px; }
}
@media (prefers-reduced-motion: reduce) { .celebrate { animation: none; } }
</style>
