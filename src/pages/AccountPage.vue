<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { Camera, CloudOff, LogOut, RefreshCw, Trash2, UploadCloud } from 'lucide-vue-next'
import PasswordField from '@/components/auth/PasswordField.vue'
import LanguageMenuItem from '@/components/i18n/LanguageMenuItem.vue'
import { useIsMobile } from '@/composables/useMediaQuery'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { useCollectionsStore } from '@/stores/collections'
import { useTaskStore } from '@/stores/tasks'
import { useAccount } from '@/composables/useAccount'
import { currentSync } from '@/composables/useBootstrap'
import { useToast } from '@/composables/useToast'
import { confirmDialog } from '@/composables/useDialogs'
import { syncStatus } from '@/services/sync'
import { markLocalOnlyDataImported, readLocalOnlyData } from '@/services/legacyImport'
import { checkPassword, PASSWORD_MIN } from '@/utils/authValidation'
import { online } from '@/pwa/pwa'
import { intlLocale, t } from '@/i18n'

const auth = useAuthStore()
const settings = useSettingsStore()
const collections = useCollectionsStore()
const tasks = useTaskStore()
const toast = useToast()
const { signOut } = useAccount()
const isMobile = useIsMobile()

onMounted(() => void auth.loadProfile().catch((e) => toast.error(e.message)))

/* ---- Profile ---- */
const name = ref(settings.settings.userName)
watch(
  () => settings.settings.userName,
  (n) => (name.value = n),
)
function saveName() {
  const n = name.value.trim().slice(0, 80)
  if (n !== settings.settings.userName) {
    settings.update({ userName: n }) // syncs to profiles.full_name
    toast.show(t('account.profile.nameUpdated'))
  }
}

const initials = computed(() =>
  (settings.settings.userName || auth.user?.email || '?')
    .split(/[\s@]+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join(''),
)
const memberSince = computed(() =>
  auth.profile?.createdAt
    ? new Date(auth.profile.createdAt).toLocaleDateString(intlLocale.value, { year: 'numeric', month: 'long', day: 'numeric' })
    : '',
)

const fileInput = ref(null)
const avatarBusy = ref(false)
async function onAvatar(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  avatarBusy.value = true
  try {
    await auth.uploadAvatar(file)
    toast.show(t('account.profile.pictureUpdated'))
  } catch (err) {
    toast.error(err.message)
  } finally {
    avatarBusy.value = false
  }
}
async function removeAvatar() {
  avatarBusy.value = true
  try {
    await auth.removeAvatar()
  } catch (err) {
    toast.error(err.message)
  } finally {
    avatarBusy.value = false
  }
}

/* ---- Password ---- */
const current = ref('')
const next = ref('')
const confirmPw = ref('')
const pwBusy = ref(false)
const pwTouched = ref(false)
const pwError = ref(null)
const pwErrors = computed(() => ({
  next: pwTouched.value && !checkPassword(next.value).ok ? t('auth.errors.passwordMin', { min: PASSWORD_MIN }) : null,
  confirm: pwTouched.value && confirmPw.value !== next.value ? t('auth.errors.mismatch') : null,
}))
async function changePassword() {
  if (pwBusy.value) return
  pwTouched.value = true
  pwError.value = current.value ? null : t('auth.errors.currentRequired')
  if (pwError.value || pwErrors.value.next || pwErrors.value.confirm) return
  pwBusy.value = true
  try {
    await auth.updatePassword(next.value, current.value)
    current.value = next.value = confirmPw.value = ''
    pwTouched.value = false
    toast.show(t('account.password.changed'))
  } catch (e) {
    pwError.value = e.message
  } finally {
    pwBusy.value = false
  }
}

/* ---- Sync ---- */
const lastSynced = computed(() =>
  syncStatus.value.lastSyncedAt
    ? new Date(syncStatus.value.lastSyncedAt).toLocaleTimeString(intlLocale.value, { hour: 'numeric', minute: '2-digit' })
    : t('account.sync.notYet'),
)
const syncing = ref(false)
async function syncNow() {
  syncing.value = true
  try {
    await currentSync()?.pull()
    await currentSync()?.push()
  } catch {
    /* status shows the problem */
  } finally {
    syncing.value = false
  }
}

/* ---- Bring data from before accounts ---- */
const legacy = ref(null)
onMounted(async () => {
  const d = await readLocalOnlyData()
  legacy.value = d && d.tasks.length ? d : null
})
async function importLegacy() {
  const d = legacy.value
  if (!d) return
  const ok = await confirmDialog({
    title: t('account.legacy.confirmTitle', { count: d.tasks.length }),
    message: t('account.legacy.confirmMessage'),
    confirmLabel: t('account.legacy.confirm'),
  })
  if (!ok) return
  // Match calendars and lists by name; create any that are missing.
  const calByName = new Map(collections.calendars.map((c) => [c.name.toLowerCase(), c.id]))
  const listByName = new Map(collections.lists.map((l) => [l.name.toLowerCase(), l.id]))
  const calIdMap = new Map()
  const listIdMap = new Map()
  for (const c of d.calendars) calIdMap.set(c.id, calByName.get(c.name.toLowerCase()) ?? collections.createCalendar(c.name, c.color).id)
  for (const l of d.lists) listIdMap.set(l.id, listByName.get(l.name.toLowerCase()) ?? collections.createList(l.name, l.color).id)
  const added = tasks.importTasks(d.tasks, (task) => ({
    calendarId: calIdMap.get(task.calendarId) ?? collections.defaultCalendarId,
    listId: task.listId ? (listIdMap.get(task.listId) ?? null) : null,
  }))
  toast.show(added ? t('account.legacy.added', { count: added }) : t('account.legacy.nothingNew'))
  // Offer it only once per browser, so it never reaches another account.
  markLocalOnlyDataImported()
  legacy.value = null
}
/** "This browser has **N tasks** from before you signed in." with the count in bold. */
const legacyParts = computed(() =>
  legacy.value
    ? t('account.legacy.found')
        .split(/(\{tasks\})/)
        .filter(Boolean)
        .map((p) =>
          p === '{tasks}' ? { strong: true, text: t('account.legacy.taskCount', { count: legacy.value.tasks.length }) } : { strong: false, text: p },
        )
    : [],
)
function dismissLegacy() {
  markLocalOnlyDataImported()
  legacy.value = null
}
</script>

<template>
  <div class="page">
    <div class="page-inner account">
      <section class="card block">
        <div class="profile">
          <div class="avatar-wrap">
            <img v-if="auth.profile?.avatarUrl" :src="auth.profile.avatarUrl" alt="" class="avatar" />
            <span v-else class="avatar initials" aria-hidden="true">{{ initials }}</span>
            <button type="button" class="avatar-btn" :disabled="avatarBusy || !online" :aria-label="t('account.profile.changePicture')" @click="fileInput?.click()"><Camera /></button>
            <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden @change="onAvatar" />
          </div>
          <div class="who">
            <p class="who-name">{{ settings.settings.userName || t('account.profile.yourName') }}</p>
            <p class="who-mail">{{ auth.user?.email }}</p>
            <p v-if="memberSince" class="who-since">{{ t('account.profile.memberSince', { date: memberSince }) }}</p>
            <button v-if="auth.profile?.avatarPath" type="button" class="link-btn" :disabled="avatarBusy" @click="removeAvatar"><Trash2 />{{ t('account.profile.removePicture') }}</button>
          </div>
        </div>
        <label class="field">
          <span class="field-label">{{ t('account.profile.displayName') }}</span>
          <input v-model="name" class="input" maxlength="80" autocomplete="name" @blur="saveName" @keydown.enter="saveName" />
        </label>
        <div class="field">
          <span class="field-label">{{ t('auth.email') }}</span>
          <input class="input" :value="auth.user?.email" readonly aria-readonly="true" />
        </div>
      </section>

      <!-- Phones: language lives in the profile menu (desktop has the flags in the top bar). -->
      <section v-if="isMobile" class="card lang-card">
        <LanguageMenuItem />
      </section>

      <section class="card block">
        <h2 class="h">{{ t('account.password.title') }}</h2>
        <form class="form" novalidate @submit.prevent="changePassword">
          <PasswordField id="acc-current" v-model="current" :label="t('account.password.current')" autocomplete="current-password" />
          <PasswordField id="acc-new" v-model="next" :label="t('auth.newPassword')" autocomplete="new-password" show-strength :error="pwErrors.next" />
          <PasswordField id="acc-confirm" v-model="confirmPw" :label="t('auth.confirmNewPassword')" autocomplete="new-password" :error="pwErrors.confirm" />
          <p v-if="pwError" class="auth-alert" role="alert">{{ pwError }}</p>
          <button type="submit" class="btn btn-primary" :disabled="pwBusy || !online">{{ pwBusy ? t('auth.saving') : t('account.password.title') }}</button>
        </form>
      </section>

      <section class="card block">
        <h2 class="h">{{ t('account.sync.title') }}</h2>
        <p class="note">
          <template v-if="!online"><CloudOff class="ic" /> {{ t('account.sync.offline') }}</template>
          <template v-else-if="syncStatus.state === 'error'">{{ t('account.sync.error', { error: syncStatus.error }) }}</template>
          <template v-else>{{ syncStatus.pending ? t('account.sync.statusWaiting', { time: lastSynced, count: syncStatus.pending }) : t('account.sync.status', { time: lastSynced }) }}</template>
        </p>
        <button type="button" class="btn btn-secondary" :disabled="syncing || !online" @click="syncNow"><RefreshCw :class="{ spin: syncing }" />{{ t('account.sync.now') }}</button>
        <template v-if="legacy">
          <div class="sep" />
          <p class="note">
            <template v-for="(p, i) in legacyParts" :key="i"><strong v-if="p.strong">{{ p.text }}</strong><template v-else>{{ p.text }}</template></template>
          </p>
          <div class="row-btns">
            <button type="button" class="btn btn-soft" @click="importLegacy"><UploadCloud />{{ t('account.legacy.add') }}</button>
            <button type="button" class="btn btn-ghost" @click="dismissLegacy">{{ t('account.legacy.notMine') }}</button>
          </div>
        </template>
      </section>

      <button type="button" class="btn btn-secondary signout" @click="signOut"><LogOut />{{ t('auth.signOut') }}</button>
    </div>
  </div>
</template>

<style scoped>
.account { display: grid; gap: var(--space-4); max-width: 560px; }
.row-btns { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.block { display: grid; gap: var(--space-4); padding: var(--space-5) var(--space-6); }
.lang-card { padding: 4px; }
.profile { display: flex; align-items: center; gap: var(--space-5); }
.avatar-wrap { position: relative; flex-shrink: 0; }
.avatar { display: grid; place-items: center; width: 76px; height: 76px; border-radius: 50%; object-fit: cover; background: var(--accent-soft); }
.initials { font-size: var(--text-xl); font-weight: var(--weight-bold); color: var(--accent-text); }
.avatar-btn {
  position: absolute; right: -2px; bottom: -2px; display: grid; place-items: center; width: 30px; height: 30px;
  border: 2px solid var(--surface); border-radius: 50%; background: var(--primary); color: var(--primary-contrast);
}
.avatar-btn svg { width: 14px; height: 14px; }
.who { display: grid; gap: 2px; min-width: 0; }
.who-name { font-size: var(--text-lg); font-weight: var(--weight-semibold); }
.who-mail { color: var(--text-2); overflow: hidden; text-overflow: ellipsis; }
.who-since { color: var(--text-3); font-size: var(--text-sm); }
.link-btn { display: inline-flex; align-items: center; gap: 4px; justify-self: start; margin-top: 4px; padding: 0; border: 0; background: none; color: var(--danger-text); font-size: var(--text-sm); }
.link-btn svg { width: 13px; height: 13px; }
.h { font-size: var(--text-md); font-weight: var(--weight-semibold); }
.form { display: grid; gap: var(--space-3); }
.form .btn { justify-self: start; }
.note { color: var(--text-2); font-size: var(--text-sm); }
.ic { width: 14px; height: 14px; vertical-align: -2px; }
.block > .btn { justify-self: start; }
.sep { height: 1px; background: var(--border); }
.signout { justify-self: start; color: var(--danger-text); }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
input[readonly] { color: var(--text-2); background: var(--surface-2); }
</style>
