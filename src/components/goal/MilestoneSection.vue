<script setup>
import { computed, toRef } from 'vue'
import { ArrowDown, ArrowUp, CalendarDays, Check, ChevronRight, Ellipsis, Pencil, Trash2 } from 'lucide-vue-next'
import TaskItem from '@/components/task/TaskItem.vue'
import InlineAdd from '@/components/task/InlineAdd.vue'
import Dropdown from '@/components/ui/Dropdown.vue'
import ProgressBar from './ProgressBar.vue'
import { useGoalStore } from '@/stores/goals'
import { useTaskStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import { useGoalActions } from '@/composables/useGoalActions'
import { useReorder } from '@/composables/useReorder'
import { formatDate, relativeDayLabel } from '@/utils/date'

/**
 * One milestone of a goal: a collapsible header with progress, its action
 * items (ordinary tasks — complete with one click, drag to reorder, open for
 * full editing) and a quick "add task" line. `milestone: null` is the
 * goal's "No milestone" group.
 */
const props = defineProps({
  goal: { type: Object, required: true },
  milestone: { type: Object, default: null },
  items: { type: Array, required: true },
  collapsed: { type: Boolean, default: false },
  first: { type: Boolean, default: false },
  last: { type: Boolean, default: false },
})
const emit = defineEmits(['toggle', 'edit'])

const goals = useGoalStore()
const tasks = useTaskStore()
const ui = useUiStore()
const actions = useGoalActions()

const p = computed(() =>
  props.milestone
    ? goals.milestoneProgress(props.milestone.id)
    : { total: props.items.filter((i) => i.status !== 'cancelled').length, done: props.items.filter((i) => i.status === 'completed').length },
)
const percent = computed(() => (props.milestone ? p.value.percent : p.value.total ? Math.round((p.value.done / p.value.total) * 100) : 0))
const late = computed(() => !!props.milestone?.dueDate && props.milestone.dueDate < ui.today && !p.value.complete)
const due = computed(() => {
  const d = props.milestone?.dueDate
  if (!d) return ''
  const rel = relativeDayLabel(d, ui.today)
  const abs = formatDate(d, { month: 'short', day: 'numeric' })
  return rel === abs ? abs : `${abs} · ${rel}`
})

const addDefaults = computed(() => ({ goalId: props.goal.id, milestoneId: props.milestone?.id ?? null }))
const { ordered, dragKey, grab, nudge } = useReorder(toRef(props, 'items'), (list) => tasks.reorder(list))
const sectionId = computed(() => `ms-${props.milestone?.id ?? 'none'}`)
</script>

<template>
  <section class="ms" :class="{ done: p.complete, late }" :style="{ '--c': goal.color || 'var(--primary)' }">
    <header class="ms-head">
      <button type="button" class="chev" :aria-expanded="!collapsed" :aria-controls="sectionId" :aria-label="collapsed ? 'Expand' : 'Collapse'" @click="emit('toggle')">
        <ChevronRight :class="{ open: !collapsed }" />
      </button>
      <button
        v-if="milestone"
        type="button"
        class="ms-check"
        :class="{ on: p.complete }"
        :aria-pressed="p.complete"
        :aria-label="p.complete ? `${milestone.title} is complete` : `Complete ${milestone.title}`"
        @click="actions.toggleMilestone(milestone)"
      >
        <Check v-if="p.complete" :stroke-width="3" />
      </button>
      <button type="button" class="ms-title-btn" @click="emit('toggle')">
        <span class="ms-title">{{ milestone ? milestone.title : 'No milestone' }}</span>
        <span class="ms-meta">
          <span>{{ p.done }}/{{ p.total }} done</span>
          <span v-if="due" class="due" :class="{ late }"><CalendarDays />{{ due }}</span>
        </span>
      </button>
      <div class="ms-bar"><ProgressBar :percent="percent" :color="goal.color" :label="`${milestone?.title ?? 'No milestone'}: ${percent}%`" /></div>
      <Dropdown v-if="milestone" placement="bottom-end" :width="190" label="Milestone actions">
        <template #trigger="{ toggle }">
          <button type="button" class="icon-btn sm" aria-label="Milestone actions" @click="toggle"><Ellipsis /></button>
        </template>
        <template #default="{ close }">
          <button type="button" role="menuitem" class="menu-item" @click="close(); emit('edit')"><Pencil />Edit milestone</button>
          <button type="button" role="menuitem" class="menu-item" :disabled="first" @click="close(); goals.moveMilestone(milestone.id, -1)"><ArrowUp />Move up</button>
          <button type="button" role="menuitem" class="menu-item" :disabled="last" @click="close(); goals.moveMilestone(milestone.id, 1)"><ArrowDown />Move down</button>
          <button type="button" role="menuitem" class="menu-item danger" @click="close(); actions.removeMilestone(milestone)"><Trash2 />Delete</button>
        </template>
      </Dropdown>
    </header>

    <div v-show="!collapsed" :id="sectionId" class="ms-body">
      <p v-if="milestone?.description" class="ms-desc">{{ milestone.description }}</p>
      <TransitionGroup tag="div" name="list" class="ms-list">
        <TaskItem
          v-for="i in ordered"
          :key="i.key"
          :inst="i"
          :show-goal="false"
          reorderable
          :dragging="dragKey === i.key"
          @grab="(e) => grab(e, i.key)"
          @nudge="(d) => nudge(i.key, d)"
        />
      </TransitionGroup>
      <p v-if="!items.length" class="ms-empty">No tasks yet — break this step into small actions you can finish in one sitting.</p>
      <InlineAdd :defaults="addDefaults" :placeholder="milestone ? `Add a task to “${milestone.title}”` : 'Add a task to this goal'" class="ms-add" />
    </div>
  </section>
</template>

<style scoped>
.ms { border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); box-shadow: var(--shadow-xs); overflow: hidden; }
.ms-head { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-2) var(--space-2) var(--space-2); }
.chev { display: grid; place-items: center; width: 28px; height: 28px; flex-shrink: 0; border: 0; border-radius: var(--radius-sm); background: none; color: var(--text-3); }
.chev:hover { background: var(--surface-hover); }
.chev svg { width: 16px; height: 16px; transition: transform var(--dur-fast) var(--ease); }
.chev svg.open { transform: rotate(90deg); }
.ms-check {
  display: grid; place-items: center; width: 22px; height: 22px; flex-shrink: 0; padding: 0;
  border: 2px solid color-mix(in srgb, var(--c) 55%, var(--border)); border-radius: 50%; background: none; color: #fff;
}
.ms-check.on { background: var(--c); border-color: var(--c); }
.ms-check svg { width: 13px; height: 13px; }
.ms-title-btn { flex: 1; min-width: 0; display: grid; gap: 1px; padding: 2px 0; border: 0; background: none; text-align: left; color: inherit; }
.ms-title { font-weight: var(--weight-semibold); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.done .ms-title { color: var(--text-3); text-decoration: line-through; text-decoration-color: var(--border-strong); }
.ms-meta { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: var(--text-xs); color: var(--text-3); font-variant-numeric: tabular-nums; }
.due { display: inline-flex; align-items: center; gap: 3px; }
.due svg { width: 12px; height: 12px; }
.due.late { color: var(--overdue); font-weight: var(--weight-semibold); }
.ms-bar { width: 96px; flex-shrink: 0; }
.ms-body { padding: 0 var(--space-3) var(--space-3) var(--space-3); border-top: 1px solid var(--border); }
.ms-desc { padding: var(--space-3) var(--space-2) 0; font-size: var(--text-sm); color: var(--text-2); white-space: pre-line; }
.ms-list { position: relative; display: grid; }
.ms-empty { padding: var(--space-3) var(--space-2) 0; font-size: var(--text-sm); color: var(--text-3); }
.ms-add { margin-top: var(--space-3); }
@media (max-width: 640px) {
  .ms-bar { width: 48px; }
  .ms-body { padding: 0 var(--space-1) var(--space-2); }
}
</style>
