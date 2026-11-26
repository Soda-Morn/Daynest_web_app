import { computed } from 'vue'
import { LANGUAGES, locale } from '@/i18n'
import { useSettingsStore } from '@/stores/settings'
import { workspaceReady } from './useBootstrap'

/**
 * The one language-switching API used by every switcher (desktop flags,
 * mobile profile sheet, sign-in pages), so they always agree. Switching is
 * instant; the choice is kept on this device and, when signed in, in the
 * account's settings (synced to other devices).
 */
export function useLanguage() {
  const settings = useSettingsStore()
  const current = computed(() => LANGUAGES.find((l) => l.code === locale.value) ?? LANGUAGES[0])
  function select(code) {
    settings.setLanguage(code, workspaceReady())
  }
  return { languages: LANGUAGES, locale, current, select }
}
