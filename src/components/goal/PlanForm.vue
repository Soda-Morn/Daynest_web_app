<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { CalendarDays, Clock, X } from 'lucide-vue-next'
import { PALETTE } from '@/constants'
import { useGoalStore } from '@/stores/goals'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { useTaskActions } from '@/composables/useTaskActions'
import { useToast } from '@/composables/useToast'
import { addDays, formatDate, weekday, weekdayNames } from '@/utils/date'
import { PLAN_DURATIONS, buildPlan, planEnd } from '@/utils/plan'
import { t } from '@/i18n'

/**
 * Plan mode of Quick Add, three short questions: what, which topics, when.
 * Creating it makes a goal plus ordinary dated tasks, so every session shows
 * up in Today, My Tasks and the calendar.
 */
const emit = defineEmits(['done'])
const goals = useGoalStore()
const settings = useSettingsStore()
const ui = useUiStore()
const actions = useTaskActions()
const toast = useToast()
const router = useRouter()

const title = ref('')
const topics = ref([])
const topicText = ref('')
const weekdays = ref([1, 3, 5])
const duration = ref('m1')
const start = ref(ui.today)
const startTime = ref('')
const endTime = ref('')
const practice = ref(true)

/* ---- Topics: Enter adds one; pasting several lines adds each line ---- */
function addTopics(raw) {
  const add = raw.split('\n').map((s) => s.trim()).filter(Boolean)
  if (add.length) topics.value = [...topics.value, ...add].slice(0, 100)
}
function onTopicEnter() {
  addTopics(topicText.value)
  topicText.value = ''
}
function onTopicPaste(e) {
  const text = e.clipboardData?.getData('text') ?? ''
  if (!text.includes('\n')) return
  e.preventDefault()
  addTopics(text)
}
const removeTopic = (i) => (topics.value = topics.value.filter((_, j) => j !== i))
/** Backspace in an empty box removes the last topic. */
function onTopicBackspace() {
  if (!topicText.value && topics.value.length) topics.value = topics.value.slice(0, -1)
}

/* ---- When ---- */
const weekStartsOn = computed(() => settings.settings.weekStartsOn)
const dayOptions = computed(() => {
  const names = weekdayNames(weekStartsOn.value, 'short')
  return names.map((label, i) => ({ value: (i + weekStartsOn.value) % 7, label }))
})
function toggleDay(d) {
  weekdays.value = weekdays.value.includes(d) ? weekdays.value.filter((x) => x !== d) : [...weekdays.value, d]
}

/* ---- Preview ---- */
const end = computed(() => planEnd(start.value || ui.today, duration.value))
// A topic still being typed counts, so the preview matches what Create will make.
const allTopics = computed(() => (topicText.value.trim() ? [...topics.value, topicText.value.trim()] : topics.value))
const plan = computed(() => buildPlan({ topics: allTopics.value, start: start.value || ui.today, end: end.value, weekdays: weekdays.value, practice: practice.value }))
const fmt = (d) => formatDate(d, { weekday: 'short', month: 'short', day: 'numeric' })
const fmtShort = (d) => formatDate(d, { month: 'short', day: 'numeric', year: d.slice(0, 4) !== ui.today.slice(0, 4) ? 'numeric' : undefined })
const PREVIEW_ROWS = 5
const previewRows = computed(() => {
  const rows = plan.value.topicTasks.map((x) => ({ date: x.date, title: x.title }))
  const r = plan.value.repeat
  if (r) {
    const name = allTopics.value.length ? t('goals.plan.practiceTitle', { title: title.value.trim() || '…' }) : title.value.trim() || '…'
    for (let d = r.startDate; d <= r.until && rows.length < PREVIEW_ROWS + 1; d = addDays(d, 1)) if (weekdays.value.includes(weekday(d))) rows.push({ date: d, title: name, repeat: true })
  }
  return rows
})
const hasTopicsLeftover = computed(() => allTopics.value.length > 0 && !plan.value.overflow)

const error = computed(() => (!weekdays.value.length ? t('goals.plan.noDays') : ''))
const canCreate = computed(() => !!title.value.trim() && !error.value && plan.value.sessions > 0)

function create() {
  if (!canCreate.value) return
  if (topicText.value.trim()) onTopicEnter()
  const name = title.value.trim()
  const p = plan.value
  const used = new Set(goals.goals.map((g) => g.color))
  const goal = goals.createGoal({
    title: name,
    startDate: start.value || ui.today,
    targetDate: p.end,
    icon: 'book',
    color: PALETTE.find((c) => !used.has(c.value))?.value ?? PALETTE[0].value,
  })
  const time = startTime.value ? { startTime: startTime.value, endTime: endTime.value > startTime.value ? endTime.value : null } : {}
  for (const x of p.topicTasks) actions.create({ title: x.title, startDate: x.date, goalId: goal.id, ...time }, { silent: true })
  if (p.repeat) {
    actions.create(
      {
        title: topics.value.length ? t('goals.plan.practiceTitle', { title: name }) : name,
        startDate: p.repeat.startDate,
        goalId: goal.id,
        recurrence: { freq: 'weekly', interval: 1, byWeekday: [...weekdays.value].sort(), until: p.repeat.until },
        ...time,
      },
      { silent: true },
    )
  }
  toast.show(t('goals.plan.created', { count: p.sessions }))
  emit('done')
  void router.push(`/goals/${goal.id}`)
}
</script>

<template>
  <form class="plan" autocomplete="off" @submit.prevent="create">
    <!-- 1. What -->
    <label class="q">
      <span class="q-label"><span class="n">1</span>{{ t('goals.plan.whatLabel') }}</span>
      <input v-model="title" class="input big" type="text" maxlength="120" :placeholder="t('goals.plan.whatPlaceholder')" data-autofocus data-1p-ignore data-lpignore="true" data-form-type="other" />
    </label>

    <!-- 2. Topics -->
    <div class="q">
      <label for="plan-topic" class="q-label"><span class="n">2</span>{{ t('goals.plan.topicsLabel') }} <span class="opt">{{ t('common.optional') }}</span></label>
      <div class="topics" @click="$refs.topicEl?.focus()">
        <span v-for="(tp, i) in topics" :key="i + tp" class="topic">
          <span class="topic-n">{{ i + 1 }}</span>{{ tp }}
          <button type="button" class="topic-x" :aria-label="t('goals.plan.removeTopic', { name: tp })" @click.stop="removeTopic(i)"><X /></button>
        </span>
        <input
          id="plan-topic"
          ref="topicEl"
          v-model="topicText"
          class="topic-input"
          type="text"
          maxlength="120"
          :placeholder="topics.length ? '' : t('goals.plan.topicsPlaceholder')"
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          @keydown.enter.prevent="onTopicEnter"
          @keydown.backspace="onTopicBackspace"
          @paste="onTopicPaste"
        />
      </div>
      <p class="hint">{{ t('goals.plan.topicsHint') }}</p>
    </div>

    <!-- 3. When -->
    <div class="q">
      <span class="q-label"><span class="n">3</span>{{ t('goals.plan.whenLabel') }}</span>
      <div class="days" role="group" :aria-label="t('goals.plan.days')">
        <button v-for="d in dayOptions" :key="d.value" type="button" class="day" :aria-pressed="weekdays.includes(d.value)" @click="toggleDay(d.value)">{{ d.label }}</button>
      </div>
      <div class="row">
        <div class="durs" role="radiogroup" :aria-label="t('goals.plan.duration')">
          <button v-for="d in PLAN_DURATIONS" :key="d.key" type="button" role="radio" class="chip" :aria-checked="duration === d.key" :class="{ active: duration === d.key }" @click="duration = d.key">{{ t(`goals.plan.durations.${d.key}`) }}</button>
        </div>
      </div>
      <div class="row">
        <label class="mini"><CalendarDays aria-hidden="true" />
          <span class="mini-lbl">{{ t('goals.plan.starting') }}</span><input v-model="start" class="input sm" type="date" :min="ui.today" required />
        </label>
        <label class="mini"><Clock aria-hidden="true" />
          <span class="mini-lbl">{{ t('tasks.fields.time') }}</span>
          <input v-model="startTime" class="input sm" type="time" :aria-label="t('tasks.fields.start')" />
          <span aria-hidden="true">–</span>
          <input v-model="endTime" class="input sm" type="time" :disabled="!startTime" :aria-label="t('tasks.fields.end')" />
        </label>
      </div>
    </div>

    <!-- Preview -->
    <div class="preview" aria-live="polite">
      <p v-if="error" class="err">{{ error }}</p>
      <template v-else-if="plan.sessions">
        <p class="pv-head">{{ t('goals.plan.preview', { count: plan.sessions, start: fmtShort(start || ui.today), end: fmtShort(plan.end) }) }}</p>
        <ul class="pv-list">
          <li v-for="r in previewRows.slice(0, PREVIEW_ROWS)" :key="r.date + r.title" :class="{ rep: r.repeat }">
            <span class="pv-date">{{ fmt(r.date) }}</span><span class="pv-title">{{ r.title }}</span>
          </li>
        </ul>
        <p v-if="plan.sessions > PREVIEW_ROWS" class="pv-more">{{ t('goals.timeline.more', { n: plan.sessions - PREVIEW_ROWS }) }}</p>
        <p v-if="plan.overflow" class="pv-note">{{ t('goals.plan.overflow', { date: fmtShort(plan.end) }) }}</p>
      </template>
      <label v-if="hasTopicsLeftover" class="keep"><input v-model="practice" type="checkbox" /> {{ t('goals.plan.fillPractice') }}</label>
    </div>

    <div class="foot">
      <span v-if="plan.sessions && !error" class="foot-sum">{{ t('goals.plan.preview', { count: plan.sessions, start: fmtShort(start || ui.today), end: fmtShort(plan.end) }) }}</span>
      <button type="submit" class="btn btn-primary" :disabled="!canCreate">{{ t('goals.plan.create') }}</button>
    </div>
  </form>
</template>

<style scoped>
.plan { display: grid; gap: var(--space-4); padding-top: var(--space-2); }
.q { display: grid; gap: var(--space-2); }
.q-label { display: flex; align-items: center; gap: 8px; font-weight: var(--weight-semibold); }
.n {
  display: grid; place-items: center; width: 22px; height: 22px; flex-shrink: 0; border-radius: 50%;
  background: var(--primary-soft); color: var(--primary-text); font-size: var(--text-xs); font-weight: var(--weight-bold);
}
.opt { font-weight: var(--weight-regular); color: var(--text-3); font-size: var(--text-sm); }
.big { height: 42px; font-size: var(--text-md); }
.topics {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-height: 42px; padding: 6px 8px;
  border: 1px solid var(--border-strong); border-radius: var(--radius); background: var(--surface); cursor: text;
}
.topics:focus-within { border-color: var(--primary); box-shadow: 0 0 0 3px var(--focus-ring, color-mix(in srgb, var(--primary) 25%, transparent)); }
.topic {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 4px 0 4px; border-radius: var(--radius-full);
  background: var(--primary-soft); color: var(--primary-text); font-size: var(--text-sm); font-weight: var(--weight-medium);
}
.topic-n { display: grid; place-items: center; min-width: 20px; height: 20px; border-radius: 50%; background: var(--surface); font-size: var(--text-xs); font-weight: var(--weight-bold); }
.topic-x { display: grid; place-items: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; opacity: 0.7; }
.topic-x:hover { opacity: 1; background: var(--surface); }
.topic-x svg { width: 12px; height: 12px; }
.topic-input { flex: 1; min-width: 140px; height: 28px; border: 0; background: transparent; outline: none; font-size: var(--text-base); color: var(--text); }
.hint { font-size: var(--text-xs); color: var(--text-3); }
.days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
.day {
  height: 36px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); color: var(--text-2);
  font-size: var(--text-sm); font-weight: var(--weight-semibold); transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
}
.day:hover { border-color: var(--border-strong); }
.day[aria-pressed='true'] { background: var(--primary); border-color: var(--primary); color: var(--on-primary, #fff); }
.row { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4); align-items: center; }
.durs { display: flex; flex-wrap: wrap; gap: 6px; }
.mini { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-sm); color: var(--text-2); }
.mini > svg { width: 16px; height: 16px; color: var(--text-3); }
.mini-lbl { color: var(--text-3); }
.input.sm { height: 32px; width: auto; padding: 0 8px; }
.preview { display: grid; gap: 6px; padding: var(--space-3); border-radius: var(--radius); background: var(--surface-sunken); }
.pv-head { font-weight: var(--weight-semibold); font-size: var(--text-sm); }
.pv-list { display: grid; gap: 2px; }
.pv-list li { display: flex; gap: var(--space-3); font-size: var(--text-sm); }
.pv-list li.rep { color: var(--text-3); }
.pv-date { width: 96px; flex-shrink: 0; color: var(--text-3); font-variant-numeric: tabular-nums; }
.pv-title { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pv-more, .pv-note { font-size: var(--text-xs); color: var(--text-3); }
.pv-note { color: var(--warning-text, var(--text-2)); }
.err { font-size: var(--text-sm); color: var(--overdue); }
.keep { display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; font-size: var(--text-sm); color: var(--text-2); cursor: pointer; }
.keep input { accent-color: var(--primary); width: 16px; height: 16px; }
/* Stays at the bottom of the dialog while the form scrolls. */
.foot {
  position: sticky; bottom: calc(var(--space-5) * -1); z-index: 1; display: flex; align-items: center; justify-content: flex-end; gap: var(--space-3);
  margin-bottom: calc(var(--space-5) * -1); padding: var(--space-3) 0 var(--space-5); border-top: 1px solid var(--border); background: var(--surface);
}
.foot-sum { margin-right: auto; min-width: 0; font-size: var(--text-xs); color: var(--text-3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
@media (pointer: coarse) { .topic-input, .big { font-size: 16px; } }
</style>
