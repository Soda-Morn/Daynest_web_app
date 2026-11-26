<script setup>
import { ref, watch } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import { useGoalStore } from '@/stores/goals'
import { ValidationError } from '@/utils/validation'
import { t } from '@/i18n'

/** Create or edit a milestone: title, description, deadline. */
const props = defineProps({
  open: { type: Boolean, required: true },
  goalId: { type: String, required: true },
  milestoneId: { type: String, default: null },
})
const emit = defineEmits(['close'])
const store = useGoalStore()

const title = ref('')
const description = ref('')
const dueDate = ref('')
const error = ref('')

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const m = props.milestoneId ? store.milestoneById.get(props.milestoneId) : null
    title.value = m?.title ?? ''
    description.value = m?.description ?? ''
    dueDate.value = m?.dueDate ?? ''
    error.value = ''
  },
  { immediate: true },
)

function save() {
  const input = { title: title.value, description: description.value, dueDate: dueDate.value || null }
  try {
    if (props.milestoneId) store.updateMilestone(props.milestoneId, input)
    else store.createMilestone(props.goalId, input)
    emit('close')
  } catch (e) {
    error.value = e instanceof ValidationError ? e.message : t('common.errors.couldNotSave')
  }
}
</script>

<template>
  <Modal :open="open" :title="milestoneId ? t('goals.milestoneDialog.editTitle') : t('goals.milestoneDialog.newTitle')" size="sm" @close="emit('close')">
    <form class="form" @submit.prevent="save">
      <label class="field">
        <span class="field-label">{{ t('goals.milestoneDialog.label') }}</span>
        <input v-model="title" class="input" type="text" maxlength="120" required data-autofocus autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" :placeholder="t('goals.milestoneDialog.placeholder')" />
      </label>
      <label class="field">
        <span class="field-label">{{ t('goals.milestoneDialog.deadline') }}</span>
        <input v-model="dueDate" class="input" type="date" />
      </label>
      <label class="field">
        <span class="field-label">{{ t('goals.milestoneDialog.description') }}</span>
        <textarea v-model="description" class="textarea" rows="3" maxlength="2000" :placeholder="t('goals.milestoneDialog.descriptionPlaceholder')" />
      </label>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <div class="actions">
        <button type="button" class="btn btn-secondary" @click="emit('close')">{{ t('common.actions.cancel') }}</button>
        <button type="submit" class="btn btn-primary" :disabled="!title.trim()">{{ milestoneId ? t('common.actions.save') : t('goals.milestoneDialog.add') }}</button>
      </div>
    </form>
  </Modal>
</template>

<style scoped>
.form { display: grid; gap: var(--space-4); }
.err { color: var(--danger); font-size: var(--text-sm); }
.actions { display: flex; justify-content: flex-end; gap: var(--space-2); }
</style>
