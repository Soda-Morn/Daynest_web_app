<script setup>
import { computed, ref } from 'vue'
import { MailCheck } from 'lucide-vue-next'
import PasswordField from '@/components/auth/PasswordField.vue'
import { useAuthStore } from '@/stores/auth'
import { checkPassword, PASSWORD_MIN, validateEmail } from '@/utils/authValidation'
import { t } from '@/i18n'

const auth = useAuthStore()

const name = ref('')
const email = ref('')
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const error = ref(null)
const sentTo = ref(null)
const touched = ref(false)

const errors = computed(() => ({
  name: name.value.trim().length > 80 ? t('auth.errors.nameMax', { max: 80 }) : null,
  email: touched.value ? validateEmail(email.value) : null,
  password: touched.value && !checkPassword(password.value).ok ? t('auth.errors.passwordMin', { min: PASSWORD_MIN }) : null,
  confirm: touched.value && confirm.value !== password.value ? t('auth.errors.mismatch') : null,
}))

async function submit() {
  if (busy.value) return
  touched.value = true
  error.value = null
  if (Object.values(errors.value).some(Boolean)) return
  busy.value = true
  try {
    const { needsConfirmation } = await auth.signUp(email.value, password.value, name.value)
    if (needsConfirmation) sentTo.value = email.value.trim()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

/** "We sent a confirmation link to **email**. Open it…" with the address in bold. */
const sentParts = computed(() =>
  t('auth.register.sentText')
    .split(/(\{email\})/)
    .filter(Boolean)
    .map((p) => (p === '{email}' ? { strong: true, text: sentTo.value } : { strong: false, text: p })),
)

async function resend() {
  if (!sentTo.value) return
  try {
    await auth.resendConfirmation(sentTo.value)
    error.value = null
  } catch (e) {
    error.value = e.message
  }
}
</script>

<template>
  <template v-if="sentTo">
    <div class="sent">
      <span class="sent-ic"><MailCheck /></span>
      <h1 class="auth-title">{{ t('auth.register.checkEmail') }}</h1>
      <p class="auth-sub">
        <template v-for="(p, i) in sentParts" :key="i"><strong v-if="p.strong">{{ p.text }}</strong><template v-else>{{ p.text }}</template></template>
      </p>
      <p v-if="error" class="auth-alert" role="alert">{{ error }}</p>
      <p class="auth-foot">
        {{ t('auth.register.didntGetIt') }} <button type="button" class="auth-link" @click="resend">{{ t('auth.register.sendAgain') }}</button> ·
        <RouterLink :to="{ name: 'login', query: { email: sentTo } }" class="auth-link">{{ t('auth.backToSignIn') }}</RouterLink>
      </p>
    </div>
  </template>
  <template v-else>
    <h1 class="auth-title">{{ t('auth.register.title') }}</h1>
    <p class="auth-sub">{{ t('common.tagline') }}</p>
    <form class="auth-form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="reg-name" class="field-label">{{ t('auth.register.yourName') }}</label>
        <input id="reg-name" v-model="name" class="input" autocomplete="name" maxlength="80" data-autofocus />
        <p v-if="errors.name" class="auth-err">{{ errors.name }}</p>
      </div>
      <div class="field">
        <label for="reg-email" class="field-label">{{ t('auth.email') }}</label>
        <input id="reg-email" v-model="email" class="input" type="email" autocomplete="email" inputmode="email" required :aria-invalid="!!errors.email" />
        <p v-if="errors.email" class="auth-err" role="alert">{{ errors.email }}</p>
      </div>
      <PasswordField id="reg-password" v-model="password" :label="t('auth.password')" autocomplete="new-password" show-strength :error="errors.password" />
      <PasswordField id="reg-confirm" v-model="confirm" :label="t('auth.confirmPassword')" autocomplete="new-password" :error="errors.confirm" />
      <p v-if="error" class="auth-alert" role="alert">{{ error }}</p>
      <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? t('auth.register.creating') : t('auth.register.submit') }}</button>
    </form>
    <p class="auth-foot">{{ t('auth.register.haveAccount') }} <RouterLink :to="{ name: 'login' }" class="auth-link">{{ t('auth.signIn') }}</RouterLink></p>
  </template>
</template>

<style scoped>
.sent { display: grid; gap: var(--space-2); text-align: center; justify-items: center; }
.sent-ic { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 16px; background: var(--primary-soft); color: var(--primary-text); margin-bottom: var(--space-2); }
.sent-ic svg { width: 24px; height: 24px; }
</style>
