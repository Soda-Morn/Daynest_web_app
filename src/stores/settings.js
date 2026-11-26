import { defineStore } from 'pinia'
import { ref } from 'vue'
import { DEFAULT_SETTINGS } from '@/constants'
import { persistence } from '@/services/persistence'
import { locale, setLocale } from '@/i18n'

const THEME_KEY = 'daynest.theme'

/** A language picked while no workspace was open (e.g. on the sign-in page). */
let pendingLanguage = null

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref({ ...DEFAULT_SETTINGS })
  let media = null

  function hydrate(saved) {
    settings.value = { ...DEFAULT_SETTINGS, ...(saved ?? {}) }
    applyTheme()
    // Only with real saved settings: hydrate(undefined) runs on sign-out, when nothing may be written.
    if (saved) syncLanguage()
  }

  /**
   * Language follows the account (or this browser's local data), so it is
   * the same on every device — except a choice just made before signing in,
   * which wins and is saved to the account.
   */
  function syncLanguage() {
    const saved = settings.value.language
    if (pendingLanguage) {
      const lang = pendingLanguage
      pendingLanguage = null
      if (lang !== saved) update({ language: lang })
      return
    }
    if (saved) setLocale(saved)
  }

  /** Called by the language switcher. `workspaceOpen` = settings can be saved now. */
  function setLanguage(code, workspaceOpen) {
    setLocale(code)
    if (!workspaceOpen) {
      pendingLanguage = code
      return
    }
    if (settings.value.language !== locale.value) update({ language: locale.value })
  }

  function update(patch) {
    settings.value = { ...settings.value, ...patch }
    persistence.saveSettings(settings.value)
    if (patch.theme !== undefined) applyTheme()
  }

  function applyTheme() {
    if (typeof window === 'undefined') return
    const pref = settings.value.theme
    try {
      localStorage.setItem(THEME_KEY, pref)
    } catch {
      /* storage may be unavailable (private mode) */
    }
    media ??= window.matchMedia?.('(prefers-color-scheme: dark)') ?? null
    const dark = pref === 'dark' || (pref === 'system' && !!media?.matches)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }

  // Follow OS theme changes while on "system". One listener for the app lifetime.
  if (typeof window !== 'undefined' && window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (settings.value.theme === 'system') applyTheme()
    })
  }

  return { settings, hydrate, update, applyTheme, setLanguage }
})
