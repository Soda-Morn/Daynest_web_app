<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import PasswordField from '@/components/auth/PasswordField.vue'
import { useAuthStore } from '@/stores/auth'
import { checkPassword, PASSWORD_MIN } from '@/utils/authValidation'
import { t } from '@/i18n'

/** Opened from the reset email: the link signs the user in for recovery. */
const auth = useAuthStore()
const router = useRouter()
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const error = ref(null)
const touched = ref(false)

// Only a session created by the reset link may set a password without the old one.
const hasSession = computed(() => !!auth.user && auth.recovery)
const errors = computed(() => ({
  password: touched.value && !checkPassword(password.value).ok ? t('auth.errors.passwordMin', { min: PASSWORD_MIN }) : null,
  confirm: touched.value && confirm.value !== password.value ? t('auth.errors.mismatch') : null,
}))

async function submit() {
  if (busy.value) return
  touched.value = true
  error.value = null
  if (errors.value.password || errors.value.confirm) return
  busy.value = true
  try {
    await auth.updatePassword(password.value)
    await router.replace({ name: 'today' })
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <h1 class="auth-title">{{ t('nav.chooseNewPassword') }}</h1>
  <template v-if="hasSession">
    <p class="auth-sub">{{ t('auth.reset.subtitle') }}</p>
    <form class="auth-form" novalidate @submit.prevent="submit">
      <PasswordField id="rp-password" v-model="password" :label="t('auth.newPassword')" autocomplete="new-password" show-strength :error="errors.password" />
      <PasswordField id="rp-confirm" v-model="confirm" :label="t('auth.confirmNewPassword')" autocomplete="new-password" :error="errors.confirm" />
      <p v-if="error" class="auth-alert" role="alert">{{ error }}</p>
      <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? t('auth.saving') : t('auth.reset.submit') }}</button>
    </form>
  </template>
  <template v-else>
    <p class="auth-alert" role="alert" style="margin-top: 16px">{{ t('auth.reset.invalid') }}</p>
    <p class="auth-foot"><RouterLink :to="{ name: 'forgot-password' }" class="auth-link">{{ t('auth.reset.requestNew') }}</RouterLink></p>
  </template>
</template>
