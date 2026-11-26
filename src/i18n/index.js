import { computed, ref } from 'vue'

/**
 * Daynest's translation system (tiny, no dependency).
 *
 * - Messages live in `src/locales/<lang>/<namespace>.json`, one file per
 *   feature (common, nav, tasks, goals, calendar…). A key is
 *   "<namespace>.<path>", e.g. t('tasks.add') or t('goals.progress.done').
 * - `locale` is one reactive ref: templates and computeds that call t()
 *   re-render as soon as it changes — no reload.
 * - Interpolation: "Moved to {day}" + t(key, { day }).
 * - Plurals: a message may be { "one": "…", "other": "…" }; pass { count }.
 *   (Khmer has no plural forms, so its messages are plain strings.)
 * - Missing keys fall back to English, then to the key itself (and warn in dev).
 *
 * To add a language: add it to LANGUAGES and create src/locales/<code>/*.json.
 */

export const LANGUAGES = [
  { code: 'en', name: 'English', intl: 'en' },
  { code: 'km', name: 'ភាសាខ្មែរ', intl: 'km-KH' },
]
export const DEFAULT_LOCALE = 'en'
const STORAGE_KEY = 'daynest.lang'

const files = import.meta.glob('../locales/*/*.json', { eager: true, import: 'default' })
/** messages[lang][namespace] = object */
const messages = {}
for (const [path, data] of Object.entries(files)) {
  const m = path.match(/locales\/([^/]+)\/([^/]+)\.json$/)
  if (!m) continue
  ;(messages[m[1]] ??= {})[m[2]] = data
}

const isSupported = (code) => LANGUAGES.some((l) => l.code === code)

function initialLocale() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isSupported(saved)) return saved
  } catch {
    /* storage unavailable */
  }
  // First visit: follow the device language when we support it.
  const nav = typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : []
  for (const l of nav) {
    const code = String(l || '').slice(0, 2).toLowerCase()
    if (isSupported(code)) return code
  }
  return DEFAULT_LOCALE
}

/** The current language code ("en" | "km"). */
export const locale = ref(initialLocale())
/** BCP-47 tag for Intl (dates, numbers). */
export const intlLocale = computed(() => LANGUAGES.find((l) => l.code === locale.value)?.intl ?? 'en')

function applyDocument() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale.value
}
applyDocument()

/**
 * Switches language everywhere at once and remembers it on this device.
 * (Saving to the account is done by the settings store; see useLanguage.)
 */
export function setLocale(code) {
  if (!isSupported(code) || code === locale.value) return
  locale.value = code
  try {
    localStorage.setItem(STORAGE_KEY, code)
  } catch {
    /* not remembered in private mode */
  }
  applyDocument()
}

function lookup(lang, key) {
  const dot = key.indexOf('.')
  if (dot === -1) return undefined
  let node = messages[lang]?.[key.slice(0, dot)]
  for (const part of key.slice(dot + 1).split('.')) {
    if (node == null || typeof node !== 'object') return undefined
    node = node[part]
  }
  return node
}

const warned = new Set()

/** Translates `key`, filling {placeholders} from `params`. */
export function t(key, params) {
  let msg = lookup(locale.value, key)
  if (msg === undefined) msg = lookup(DEFAULT_LOCALE, key)
  if (msg === undefined) {
    if (import.meta.env?.DEV && !warned.has(key)) {
      warned.add(key)
      console.warn(`[i18n] missing key: ${key}`)
    }
    return key
  }
  if (typeof msg === 'object') {
    const n = params?.count
    msg = (n === 1 ? msg.one : msg.other) ?? msg.other ?? msg.one ?? key
  }
  if (!params) return msg
  return msg.replace(/\{(\w+)\}/g, (all, name) => (params[name] !== undefined && params[name] !== null ? String(params[name]) : all))
}

/** True when the key exists (in the current language or English). */
export function te(key) {
  return lookup(locale.value, key) !== undefined || lookup(DEFAULT_LOCALE, key) !== undefined
}

/** For tests and tooling: every message, by language and namespace. */
export function allMessages() {
  return messages
}
