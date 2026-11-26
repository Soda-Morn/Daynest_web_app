<script setup>
import { ref } from 'vue'
import { Check, ChevronRight, Languages } from 'lucide-vue-next'
import Modal from '@/components/ui/Modal.vue'
import FlagIcon from './FlagIcon.vue'
import { useLanguage } from '@/composables/useLanguage'
import { t } from '@/i18n'

/**
 * "Language / ភាសា" row for the mobile profile menu. Tapping it opens a
 * small sheet with the languages; picking one switches the whole app at once
 * and closes the sheet.
 */
const { languages, locale, current, select } = useLanguage()
const open = ref(false)

function pick(code) {
  select(code)
  open.value = false
}
</script>

<template>
  <button type="button" class="lang-row" @click="open = true">
    <Languages class="ic" aria-hidden="true" />
    <span class="label">{{ t('common.language.labelBoth') }}</span>
    <span class="value"><FlagIcon :code="current.code" :size="18" />{{ current.name }}</span>
    <ChevronRight class="chev" aria-hidden="true" />
  </button>

  <Modal :open="open" :title="t('common.language.choose')" size="sm" @close="open = false">
    <div class="opts" role="radiogroup" :aria-label="t('common.language.label')">
      <button
        v-for="l in languages"
        :key="l.code"
        type="button"
        role="radio"
        class="opt"
        :aria-checked="locale === l.code"
        :lang="l.code"
        @click="pick(l.code)"
      >
        <FlagIcon :code="l.code" :size="28" />
        <span class="opt-name">{{ l.name }}</span>
        <Check v-if="locale === l.code" class="tick" :stroke-width="2.5" />
      </button>
    </div>
  </Modal>
</template>

<style scoped>
.lang-row {
  display: flex; align-items: center; gap: var(--space-3); width: 100%; min-height: 52px; padding: 0 var(--space-3);
  border: 0; border-radius: var(--radius); background: none; color: var(--text);
  font-size: var(--text-md); font-weight: var(--weight-medium); text-align: left;
}
.lang-row:active { background: var(--surface-hover); }
.ic { width: 20px; height: 20px; color: var(--primary-text); flex-shrink: 0; }
.label { flex: 1; min-width: 0; }
.value { display: inline-flex; align-items: center; gap: 6px; color: var(--text-3); font-size: var(--text-sm); font-weight: var(--weight-regular); }
.chev { width: 18px; height: 18px; color: var(--text-3); flex-shrink: 0; }
.opts { display: grid; gap: var(--space-2); padding-bottom: var(--space-2); }
.opt {
  display: flex; align-items: center; gap: var(--space-3); min-height: 56px; padding: 0 var(--space-4);
  border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface);
  color: var(--text); font-size: var(--text-md); text-align: left;
  transition: background var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
  -webkit-tap-highlight-color: transparent;
}
.opt:hover { background: var(--surface-hover); }
.opt:active { transform: scale(0.98); }
.opt[aria-checked='true'] { border-color: var(--primary); background: var(--primary-soft); }
.opt-name { flex: 1; font-weight: var(--weight-medium); }
.tick { width: 20px; height: 20px; color: var(--primary-text); }
</style>
