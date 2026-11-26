<script setup>
import { computed, ref, watch } from 'vue'
import { Minus, Plus, Trash2 } from 'lucide-vue-next'
import Modal from '@/components/ui/Modal.vue'
import ColorPicker from '@/components/ui/ColorPicker.vue'
import Segmented from '@/components/ui/Segmented.vue'
import { PALETTE } from '@/constants'
import { useHabitStore } from '@/stores/habits'
import { useToast } from '@/composables/useToast'
import { confirmDialog } from '@/composables/useDialogs'
import { clampTarget, FREQUENCIES, MAX_TARGET } from '@/utils/habits'
import { ValidationError } from '@/utils/validation'
import { t } from '@/i18n'

/** Create / edit / delete a habit. `habitId` null = new habit. */
const props = defineProps({
  open: { type: Boolean, required: true },
  habitId: { type: String, default: null },
})
const emit = defineEmits(['close'])

const store = useHabitStore()
const toast = useToast()

const name = ref('')
const description = ref('')
const frequency = ref('daily')
const target = ref(1)
const color = ref(PALETTE[0].value)
const time = ref('')
const error = ref('')

const editing = computed(() => (props.habitId ? (store.habitById.get(props.habitId) ?? null) : null))
const max = computed(() => MAX_TARGET[frequency.value])
const targetUnit = computed(() => t(frequency.value === 'weekly' ? 'habits.dialog.perWeek' : 'habits.dialog.perMonth', { count: target.value }))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const h = editing.value
    error.value = ''
    name.value = h?.name ?? ''
    description.value = h?.description ?? ''
    frequency.value = h?.frequency ?? 'daily'
    target.value = h?.target ?? 1
    time.value = h?.time ?? ''
    const used = new Set(store.habits.map((x) => x.color))
    color.value = h?.color ?? PALETTE.find((p) => !used.has(p.value))?.value ?? PALETTE[0].value
  },
  { immediate: true },
)

// Switching frequency keeps the target valid (e.g. 20/month → 7/week).
watch(frequency, (f) => (target.value = clampTarget(f, target.value)))

function step(by) {
  target.value = clampTarget(frequency.value, target.value + by)
}

function save() {
  const input = { name: name.value, description: description.value, frequency: frequency.value, target: target.value, color: color.value, time: time.value || null }
  try {
    if (editing.value) store.updateHabit(editing.value.id, input)
    else store.createHabit(input)
    emit('close')
  } catch (e) {
    error.value = e instanceof ValidationError ? e.message : t('common.errors.couldNotSave')
  }
}

async function remove() {
  const h = editing.value
  if (!h) return
  const count = store.doneDates(h.id).size
  const ok = await confirmDialog({
    title: t('habits.dialog.deleteTitle', { name: h.name }),
    message: count ? t('habits.dialog.deleteMessage', { count }) : t('habits.dialog.deleteNoCheckins'),
    confirmLabel: t('common.actions.delete'),
    danger: true,
  })
  if (!ok) return
  store.deleteHabit(h.id)
  toast.show(t('habits.dialog.deleted', { name: h.name }))
  emit('close')
}
</script>

<template>
  <Modal :open="open" :title="editing ? t('habits.dialog.editTitle') : t('habits.dialog.newTitle')" size="sm" @close="emit('close')">
    <form class="form" @submit.prevent="save">
      <label class="field">
        <span class="field-label">{{ t('habits.dialog.name') }}</span>
        <input v-model="name" class="input" type="text" maxlength="80" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" required data-autofocus :aria-invalid="!!error" :placeholder="t('habits.dialog.namePlaceholder')" />
      </label>
      <p v-if="error" class="err" role="alert">{{ error }}</p>

      <div class="field">
        <span class="field-label">{{ t('habits.dialog.howOften') }}</span>
        <Segmented v-model="frequency" :options="FREQUENCIES" :label="t('habits.dialog.howOften')" />
      </div>

      <div v-if="frequency !== 'daily'" class="field">
        <span id="habit-target" class="field-label">{{ t('habits.dialog.goal') }}</span>
        <div class="target" role="group" aria-labelledby="habit-target">
          <button type="button" class="icon-btn sm" :aria-label="t('habits.dialog.fewerDays')" :disabled="target <= 1" @click="step(-1)"><Minus /></button>
          <output class="target-n" aria-live="polite">{{ target }}</output>
          <button type="button" class="icon-btn sm" :aria-label="t('habits.dialog.moreDays')" :disabled="target >= max" @click="step(1)"><Plus /></button>
          <span class="target-unit">{{ targetUnit }}</span>
        </div>
      </div>

      <div class="field">
        <label for="habit-time" class="field-label">{{ t('habits.dialog.time') }} <span class="opt">{{ t('common.optional') }}</span></label>
        <div class="time-row">
          <input id="habit-time" v-model="time" class="input time-input" type="time" step="300" />
          <button v-if="time" type="button" class="btn btn-ghost btn-sm" @click="time = ''">{{ t('common.actions.clear') }}</button>
        </div>
        <span class="hint">{{ time ? t('habits.dialog.timeHintSet') : t('habits.dialog.timeHintEmpty') }}</span>
      </div>

      <label class="field">
        <span class="field-label">{{ t('habits.dialog.note') }} <span class="opt">{{ t('common.optional') }}</span></span>
        <textarea v-model="description" class="textarea" maxlength="1000" rows="2" :placeholder="t('habits.dialog.notePlaceholder')" />
      </label>

      <div class="field">
        <span class="field-label">{{ t('common.colors.label') }}</span>
        <ColorPicker v-model="color" />
      </div>

      <div class="actions">
        <button v-if="editing" type="button" class="btn btn-ghost danger" @click="remove"><Trash2 />{{ t('common.actions.delete') }}</button>
        <span class="spacer" />
        <button type="button" class="btn btn-secondary" @click="emit('close')">{{ t('common.actions.cancel') }}</button>
        <button type="submit" class="btn btn-primary" :disabled="!name.trim()">{{ editing ? t('common.actions.save') : t('common.actions.create') }}</button>
      </div>
    </form>
  </Modal>
</template>

<style scoped>
.form { display: grid; gap: var(--space-4); }
.err { color: var(--danger); font-size: var(--text-sm); margin-top: calc(var(--space-2) * -1); }
.opt { text-transform: none; letter-spacing: 0; font-weight: var(--weight-medium); }
.target { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.target-n { min-width: 2ch; text-align: center; font-size: var(--text-lg); font-weight: var(--weight-semibold); font-variant-numeric: tabular-nums; }
.target-unit { color: var(--text-2); font-size: var(--text-sm); }
.time-row { display: flex; align-items: center; gap: var(--space-2); }
.time-input { width: 140px; }
.hint { font-size: var(--text-xs); color: var(--text-3); }
.actions { display: flex; gap: var(--space-2); align-items: center; margin-top: var(--space-2); }
.spacer { flex: 1; }
.danger { color: var(--danger); }
</style>
