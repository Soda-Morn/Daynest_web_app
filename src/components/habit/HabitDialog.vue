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
const unit = computed(() => (frequency.value === 'weekly' ? 'week' : 'month'))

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
    error.value = e instanceof ValidationError ? e.message : 'Could not save'
  }
}

async function remove() {
  const h = editing.value
  if (!h) return
  const count = store.doneDates(h.id).size
  const ok = await confirmDialog({
    title: `Delete “${h.name}”?`,
    message: count ? `Its ${count} check-in${count === 1 ? '' : 's'} will be deleted too.` : 'This habit has no check-ins yet.',
    confirmLabel: 'Delete',
    danger: true,
  })
  if (!ok) return
  store.deleteHabit(h.id)
  toast.show(`Deleted “${h.name}”`)
  emit('close')
}
</script>

<template>
  <Modal :open="open" :title="editing ? 'Edit habit' : 'New habit'" size="sm" @close="emit('close')">
    <form class="form" @submit.prevent="save">
      <label class="field">
        <span class="field-label">Name</span>
        <input v-model="name" class="input" type="text" maxlength="80" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" required data-autofocus :aria-invalid="!!error" placeholder="e.g. Drink water, Read 20 pages" />
      </label>
      <p v-if="error" class="err" role="alert">{{ error }}</p>

      <div class="field">
        <span class="field-label">How often</span>
        <Segmented v-model="frequency" :options="FREQUENCIES" label="How often" />
      </div>

      <div v-if="frequency !== 'daily'" class="field">
        <span id="habit-target" class="field-label">Goal</span>
        <div class="target" role="group" aria-labelledby="habit-target">
          <button type="button" class="icon-btn sm" aria-label="Fewer days" :disabled="target <= 1" @click="step(-1)"><Minus /></button>
          <output class="target-n" aria-live="polite">{{ target }}</output>
          <button type="button" class="icon-btn sm" aria-label="More days" :disabled="target >= max" @click="step(1)"><Plus /></button>
          <span class="target-unit">{{ target === 1 ? 'day' : 'days' }} a {{ unit }}</span>
        </div>
      </div>

      <div class="field">
        <label for="habit-time" class="field-label">Time <span class="opt">(optional)</span></label>
        <div class="time-row">
          <input id="habit-time" v-model="time" class="input time-input" type="time" step="300" />
          <button v-if="time" type="button" class="btn btn-ghost btn-sm" @click="time = ''">Clear</button>
        </div>
        <span class="hint">{{ time ? 'Shown on your calendar at this time.' : 'Add a time to show this habit on your calendar.' }}</span>
      </div>

      <label class="field">
        <span class="field-label">Note <span class="opt">(optional)</span></span>
        <textarea v-model="description" class="textarea" maxlength="1000" rows="2" placeholder="Why it matters, or how you’ll do it" />
      </label>

      <div class="field">
        <span class="field-label">Colour</span>
        <ColorPicker v-model="color" />
      </div>

      <div class="actions">
        <button v-if="editing" type="button" class="btn btn-ghost danger" @click="remove"><Trash2 />Delete</button>
        <span class="spacer" />
        <button type="button" class="btn btn-secondary" @click="emit('close')">Cancel</button>
        <button type="submit" class="btn btn-primary" :disabled="!name.trim()">{{ editing ? 'Save' : 'Create' }}</button>
      </div>
    </form>
  </Modal>
</template>

<style scoped>
.form { display: grid; gap: var(--space-4); }
.err { color: var(--danger); font-size: var(--text-sm); margin-top: calc(var(--space-2) * -1); }
.opt { text-transform: none; letter-spacing: 0; font-weight: var(--weight-medium); }
.target { display: flex; align-items: center; gap: var(--space-2); }
.target-n { min-width: 2ch; text-align: center; font-size: var(--text-lg); font-weight: var(--weight-semibold); font-variant-numeric: tabular-nums; }
.target-unit { color: var(--text-2); font-size: var(--text-sm); }
.time-row { display: flex; align-items: center; gap: var(--space-2); }
.time-input { width: 140px; }
.hint { font-size: var(--text-xs); color: var(--text-3); }
.actions { display: flex; gap: var(--space-2); align-items: center; margin-top: var(--space-2); }
.spacer { flex: 1; }
.danger { color: var(--danger); }
</style>
