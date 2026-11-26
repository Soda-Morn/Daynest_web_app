<script setup>
import { Check, ChevronDown } from 'lucide-vue-next'
import Dropdown from '@/components/ui/Dropdown.vue'
import FlagIcon from './FlagIcon.vue'
import { useLanguage } from '@/composables/useLanguage'
import { t } from '@/i18n'

/**
 * Language picker for the desktop top bar (and the sign-in pages): a compact
 * button showing the current flag; it opens a small menu with every language.
 */
const { languages, locale, current, select } = useLanguage()
</script>

<template>
  <!-- One root element, so a parent's class (e.g. positioning on the sign-in page) applies. -->
  <div class="lang-picker">
  <Dropdown placement="bottom-end" :width="190" :label="t('common.language.choose')">
    <template #trigger="{ toggle, open }">
      <button
        type="button"
        class="lang-btn"
        :class="{ open }"
        :aria-label="`${t('common.language.label')}: ${current.name}`"
        :title="current.name"
        aria-haspopup="menu"
        :aria-expanded="open"
        @click="toggle"
      >
        <FlagIcon :code="current.code" :size="20" />
        <ChevronDown class="chev" aria-hidden="true" />
      </button>
    </template>
    <template #default="{ close }">
      <button
        v-for="l in languages"
        :key="l.code"
        type="button"
        role="menuitemradio"
        class="menu-item lang-item"
        :aria-checked="locale === l.code"
        :lang="l.code"
        @click="select(l.code); close()"
      >
        <FlagIcon :code="l.code" :size="20" />
        <span>{{ l.name }}</span>
        <Check v-if="locale === l.code" class="tick" />
      </button>
    </template>
  </Dropdown>
  </div>
</template>

<style scoped>
.lang-picker { display: inline-flex; flex-shrink: 0; }
.lang-btn {
  display: inline-flex; align-items: center; gap: 4px; height: 32px; padding: 0 6px 0 8px; flex-shrink: 0;
  border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface);
  transition: background var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease);
}
.lang-btn:hover, .lang-btn.open { background: var(--surface-hover); border-color: var(--border-strong); }
.chev { width: 14px; height: 14px; color: var(--text-3); transition: transform var(--dur-fast) var(--ease); }
.lang-btn.open .chev { transform: rotate(180deg); }
.lang-item { gap: 10px; }
.lang-item .tick { margin-left: auto; width: 16px; height: 16px; color: var(--primary-text) !important; }
</style>
