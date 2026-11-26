import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource-variable/plus-jakarta-sans'
// Khmer glyphs (any Khmer text, UI or user content). Its unicode-range means
// the file is only downloaded when Khmer characters are on screen.
import '@fontsource-variable/noto-sans-khmer'
import './assets/styles/tokens.css'
import './assets/styles/base.css'
import App from './App.vue'
import { router } from './router'
import { t } from './i18n'

import { initPwa } from './pwa/pwa'

initPwa()
const app = createApp(App)
// `$t` in any template (components may also import { t } from '@/i18n').
app.config.globalProperties.$t = t
app.use(createPinia())
app.use(router)
app.mount('#app')

if (import.meta.env.DEV) {
  // Dev-only hooks for performance testing from the console / browser tools.
  void import('./dev/devtools').then((m) => m.installDevTools())
}
