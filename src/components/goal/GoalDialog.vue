<script setup>
import { computed, ref, watch } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import Modal from '@/components/ui/Modal.vue'
import ColorPicker from '@/components/ui/ColorPicker.vue'
import GoalIcon from './GoalIcon.vue'
import { PALETTE, PRIORITIES } from '@/constants'
import { useGoalStore } from '@/stores/goals'
import { goalCategorySuggestions, GOAL_ICONS } from '@/utils/goals'
import { ValidationError } from '@/utils/validation'
import { priorityLabel } from '@/i18n/labels'
import { t } from '@/i18n'

/**
 * Create or edit a goal. Creating needs only a title — dates, category,
 * notes and the rest can be filled in now ("More details") or later.
 */
const props = defineProps({
  open: { type: Boolean, required: true },
  goalId: { type: String, default: null },
})
const emit = defineEmits(['close', 'saved'])
const store = useGoalStore()

const blank = () => ({ title: '', description: '', category: '', startDate: '', targetDate: '', priority: 'medium', color: PALETTE[0].value, icon: 'target', notes: '' })
const form = ref(blank())
const more = ref(false)
const error = ref('')
const editing = computed(() => (props.goalId ? store.goalById.get(props.goalId) : null))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    error.value = ''
    const g = editing.value
    if (g) {
      form.value = { ...blank(), ...g, startDate: g.startDate ?? '', targetDate: g.targetDate ?? '', color: g.color ?? PALETTE[0].value }
      more.value = true
    } else {
      const used = new Set(store.goals.map((x) => x.color))
      form.value = { ...blank(), color: PALETTE.find((p) => !used.has(p.value))?.value ?? PALETTE[0].value }
      more.value = false
    }
  },
  { immediate: true },
)

function save() {
  const f = form.value
  const input = { ...f, startDate: f.startDate || null, targetDate: f.targetDate || null }
  try {
    const goal = editing.value ? store.updateGoal(editing.value.id, input) : store.createGoal(input)
    emit('saved', goal, !editing.value)
    emit('close')
  } catch (e) {
    error.value = e instanceof ValidationError ? e.message : t('goals.dialog.couldNotSave')
  }
}
</script>

<template>
  <Modal :open="open" :title="editing ? t('goals.dialog.editTitle') : t('goals.dialog.newTitle')" size="md" @close="emit('close')">
    <form class="form" @submit.prevent="save">
      <label class="field">
        <span class="field-label">{{ t('goals.dialog.achieve') }}</span>
        <input v-model="form.title" class="input" type="text" maxlength="120" required data-autofocus autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" :aria-invalid="!!error" :placeholder="t('goals.dialog.titlePlaceholder')" />
      </label>

      <div class="row2">
        <label class="field">
          <span class="field-label">{{ t('goals.dialog.targetDate') }}</span>
          <input v-model="form.targetDate" class="input" type="date" :min="form.startDate || undefined" />
        </label>
        <div class="field">
          <span class="field-label">{{ t('goals.dialog.icon') }}</span>
          <div class="icons" role="radiogroup" :aria-label="t('goals.dialog.icon')">
            <button v-for="i in GOAL_ICONS" :key="i" type="button" role="radio" class="icon-opt" :aria-checked="form.icon === i" :aria-label="t(`goals.icons.${i}`)" @click="form.icon = i">
              <GoalIcon :icon="i" :color="form.icon === i ? form.color : null" :size="30" />
            </button>
          </div>
        </div>
      </div>

      <div class="field">
        <span class="field-label">{{ t('common.colors.label') }}</span>
        <ColorPicker v-model="form.color" />
      </div>

      <button type="button" class="more-btn" :aria-expanded="more" @click="more = !more">
        {{ more ? t('goals.dialog.fewerDetails') : t('goals.dialog.moreDetails') }}<ChevronDown :class="{ up: more }" />
      </button>

      <template v-if="more">
        <label class="field">
          <span class="field-label">{{ t('goals.dialog.whyItMatters') }} <span class="opt">{{ t('goals.dialog.descriptionHint') }}</span></span>
          <textarea v-model="form.description" class="textarea" rows="2" maxlength="2000" :placeholder="t('goals.dialog.descriptionPlaceholder')" />
        </label>
        <div class="row2">
          <label class="field">
            <span class="field-label">{{ t('goals.dialog.category') }}</span>
            <input v-model="form.category" class="input" type="text" maxlength="40" list="goal-categories" :placeholder="t('goals.dialog.categoryPlaceholder')" />
            <datalist id="goal-categories"><option v-for="c in goalCategorySuggestions()" :key="c" :value="c" /></datalist>
          </label>
          <label class="field">
            <span class="field-label">{{ t('goals.dialog.startDate') }}</span>
            <input v-model="form.startDate" class="input" type="date" :max="form.targetDate || undefined" />
          </label>
        </div>
        <label class="field">
          <span class="field-label">{{ t('common.priority.label') }}</span>
          <select v-model="form.priority" class="select">
            <option v-for="p in PRIORITIES" :key="p.value" :value="p.value">{{ priorityLabel(p.value) }}</option>
          </select>
        </label>
        <label class="field">
          <span class="field-label">{{ t('goals.dialog.notes') }}</span>
          <textarea v-model="form.notes" class="textarea" rows="3" maxlength="20000" :placeholder="t('goals.dialog.notesPlaceholder')" />
        </label>
      </template>

      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <div class="actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">{{ t('common.actions.cancel') }}</button>
        <button type="submit" class="btn btn-primary" :disabled="!form.title.trim()">{{ editing ? t('common.actions.save') : t('goals.dialog.create') }}</button>
      </div>
    </form>
  </Modal>
</template>

<style scoped>
.form { display: grid; gap: var(--space-4); }
.row2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4); }
.icons { display: flex; flex-wrap: wrap; gap: 4px; }
.icon-opt { padding: 2px; border: 2px solid transparent; border-radius: 12px; background: none; }
.icon-opt[aria-checked='true'] { border-color: var(--border-strong); }
.more-btn { display: inline-flex; align-items: center; gap: 4px; justify-self: start; padding: 0; border: 0; background: none; color: var(--primary-text); font-size: var(--text-sm); font-weight: var(--weight-medium); }
.more-btn svg { width: 15px; height: 15px; transition: transform var(--dur-fast) var(--ease); }
.more-btn svg.up { transform: rotate(180deg); }
.opt { text-transform: none; letter-spacing: 0; font-weight: var(--weight-medium); }
.err { color: var(--danger); font-size: var(--text-sm); }
.actions { display: flex; justify-content: flex-end; gap: var(--space-2); }
@media (max-width: 560px) { .row2 { grid-template-columns: 1fr; } }
</style>
