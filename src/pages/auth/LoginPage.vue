<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import PasswordField from '@/components/auth/PasswordField.vue'
import { useAuthStore } from '@/stores/auth'
import { validateEmail } from '@/utils/authValidation'
import { t } from '@/i18n'

const auth = useAuthStore()
const route = useRoute()

const email = ref(typeof route.query.email === 'string' ? route.query.email : '')
const password = ref('')
const error = ref(null)
const busy = ref(false)
const unconfirmed = ref(false)
// A key, or a message already translated when it was set (resend).
const notice = ref(route.query.confirmed ? { key: 'auth.login.confirmed' } : route.query.reset ? { key: 'auth.login.passwordChanged' } : null)
const noticeText = computed(() => (notice.value ? t(notice.value.key, notice.value.params) : null))

async function submit() {
  if (busy.value) return // no double submits
  error.value = validateEmail(email.value) ?? (password.value ? null : t('auth.errors.passwordRequired'))
  if (error.value) return
  busy.value = true
  unconfirmed.value = false
  try {
    await auth.signIn(email.value, password.value)
    // The router guard / App watcher takes it from here.
  } catch (e) {
    error.value = e.message
    unconfirmed.value = !!e.unconfirmed
  } finally {
    busy.value = false
  }
}

async function resend() {
  try {
    await auth.resendConfirmation(email.value)
    notice.value = { key: 'auth.login.resent', params: { email: email.value.trim() } }
    error.value = null
    unconfirmed.value = false
  } catch (e) {
    error.value = e.message
  }
}
</script>

<template>
  <h1 class="auth-title">{{ t('auth.login.title') }}</h1>
  <p class="auth-sub">{{ t('auth.login.subtitle') }}</p>
  <form class="auth-form" novalidate @submit.prevent="submit">
    <p v-if="noticeText" class="auth-alert ok" role="status">{{ noticeText }}</p>
    <div class="field">
      <label for="login-email" class="field-label">{{ t('auth.email') }}</label>
      <input id="login-email" v-model="email" class="input" type="email" autocomplete="email" inputmode="email" required data-autofocus />
    </div>
    <PasswordField id="login-password" v-model="password" :label="t('auth.password')" autocomplete="current-password" />
    <div class="field-row">
      <span />
      <RouterLink :to="{ name: 'forgot-password', query: email ? { email } : {} }" class="auth-link">{{ t('auth.login.forgot') }}</RouterLink>
    </div>
    <p v-if="error" class="auth-alert" role="alert">
      {{ error }}
      <button v-if="unconfirmed" type="button" class="auth-link" @click="resend">{{ t('auth.login.resend') }}</button>
    </p>
    <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? t('auth.login.signingIn') : t('auth.signIn') }}</button>
  </form>
  <p class="auth-foot">{{ t('auth.login.newHere') }} <RouterLink :to="{ name: 'register' }" class="auth-link">{{ t('auth.login.createAccount') }}</RouterLink></p>
</template>
