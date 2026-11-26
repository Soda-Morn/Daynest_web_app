<script setup>
import { computed, ref, watch } from 'vue'
import { Download, LogOut, MonitorDown, Upload } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { cloudEnabled } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'
import { useAccount } from '@/composables/useAccount'
import Modal from '@/components/ui/Modal.vue'
import Segmented from '@/components/ui/Segmented.vue'
import LanguageMenuItem from '@/components/i18n/LanguageMenuItem.vue'
import { useIsMobile } from '@/composables/useMediaQuery'
import { useUiStore } from '@/stores/ui'
import { useSettingsStore } from '@/stores/settings'
import { useCollectionsStore } from '@/stores/collections'
import { useTaskStore } from '@/stores/tasks'
import { useGoalStore } from '@/stores/goals'
import { useToast } from '@/composables/useToast'
import { confirmDialog } from '@/composables/useDialogs'
import { notificationSupport, requestNotificationPermission } from '@/composables/useReminders'
import { canInstall, installed, isIOS, promptInstall } from '@/pwa/pwa'
import { REMINDER_OPTIONS } from '@/constants'
import { createBackup, downloadJson, parseBackup } from '@/services/backup'
import { persistence } from '@/services/persistence'
import { ValidationError } from '@/utils/validation'
import { t } from '@/i18n'
import { reminderLabel } from '@/i18n/labels'
import { formatDate } from '@/utils/date'

const ui = useUiStore()
const settings = useSettingsStore()
const collections = useCollectionsStore()
const tasks = useTaskStore()
const goals = useGoalStore()
const toast = useToast()
const isMobile = useIsMobile()

const auth = useAuthStore()
const router = useRouter()
const { signOut } = useAccount()
function goAccount() {
  ui.settingsOpen = false
  void router.push({ name: 'account' })
}
function doSignOut() {
  ui.settingsOpen = false
  void signOut()
}

const name = ref(settings.settings.userName)
watch(
  () => ui.settingsOpen,
  (o) => o && (name.value = settings.settings.userName),
)

function saveName() {
  const n = name.value.trim().slice(0, 60)
  if (n !== settings.settings.userName) settings.update({ userName: n })
}

/* Permission is only requested here, after the user turns reminders on. */
const permission = ref(notificationSupport())
async function toggleReminders(on) {
  if (on) {
    const granted = await requestNotificationPermission()
    permission.value = notificationSupport()
    if (!granted) toast.show(t('settings.reminders.notAllowed'))
  }
  settings.update({ remindersEnabled: on })
}
const notifyHint = computed(() => {
  switch (permission.value) {
    case 'unsupported':
      return t('settings.reminders.unsupported')
    case 'denied':
      return t('settings.reminders.blocked')
    default:
      return t('settings.reminders.hint')
  }
})
function setDefaultReminder(v) {
  settings.update({ defaultReminder: v === '' ? null : +v })
}

const ios = isIOS()
async function install() {
  if (await promptInstall()) toast.show(t('settings.install.done'))
}

function exportData() {
  const backup = createBackup({
    tasks: tasks.tasks,
    calendars: collections.calendars,
    lists: collections.lists,
    goals: goals.goals,
    milestones: goals.milestones,
    settings: settings.settings,
  })
  downloadJson(backup, `daynest-backup-${ui.today}.json`)
}

const fileInput = ref(null)
async function importData(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  // Restoring replaces everything; with an account that would not reach the server, so it is local-only.
  if (!file || cloudEnabled) return
  try {
    const backup = parseBackup(await file.text())
    const ok = await confirmDialog({
      title: t('settings.data.replaceTitle'),
      message: t('settings.data.replaceMessage', { tasks: backup.tasks.length, calendars: backup.calendars.length, lists: backup.lists.length }),
      confirmLabel: t('settings.data.import'),
      danger: true,
    })
    if (!ok) return
    collections.hydrate(backup.calendars, backup.lists)
    goals.hydrate(backup.goals, backup.milestones)
    tasks.replaceAll(backup.tasks)
    persistence.replaceAll({
      tasks: tasks.tasks,
      calendars: backup.calendars,
      lists: backup.lists,
      goals: backup.goals,
      milestones: backup.milestones,
      settings: undefined,
    })
    toast.show(t('settings.data.imported'))
  } catch (err) {
    toast.error(err instanceof ValidationError ? err.message : t('settings.data.readError'))
  }
}

async function eraseAll() {
  const ok = await confirmDialog({
    title: t('settings.data.deleteAllTitle'),
    message: t('settings.data.deleteAllMessage', { count: tasks.count }),
    confirmLabel: t('settings.data.deleteAllConfirm'),
    danger: true,
  })
  if (!ok) return
  tasks.deleteTasks(tasks.tasks.map((task) => task.id))
  toast.show(t('settings.data.deletedAll'))
}

const weekStart = computed(() => String(settings.settings.weekStartsOn))

const themeOptions = computed(() => [
  { value: 'system', label: t('settings.appearance.themeSystem') },
  { value: 'light', label: t('settings.appearance.themeLight') },
  { value: 'dark', label: t('settings.appearance.themeDark') },
])
// 2023-01-02 was a Monday, 2023-01-01 a Sunday: weekday names in the current language.
const weekStartOptions = computed(() => [
  { value: '1', label: formatDate('2023-01-02', { weekday: 'long' }) },
  { value: '0', label: formatDate('2023-01-01', { weekday: 'long' }) },
])

/** "On iPhone or iPad: tap **Share**, then **Add to Home Screen**." with the bold parts kept. */
const iosParts = computed(() =>
  t('settings.install.ios')
    .split(/(\{share\}|\{addHome\})/)
    .filter(Boolean)
    .map((p) =>
      p === '{share}'
        ? { strong: true, text: t('settings.install.share') }
        : p === '{addHome}'
          ? { strong: true, text: t('settings.install.addHome') }
          : { strong: false, text: p },
    ),
)
</script>

<template>
  <Modal :open="ui.settingsOpen" :title="t('settings.title')" size="md" @close="ui.settingsOpen = false">
    <div class="settings">
      <section v-if="cloudEnabled" class="grp">
        <h3 class="section-title">{{ t('settings.account.title') }}</h3>
        <div class="line">
          <span>{{ auth.user?.email }}<small>{{ t('settings.account.hint') }}</small></span>
          <button type="button" class="btn btn-secondary btn-sm" @click="goAccount">{{ t('settings.account.manage') }}</button>
        </div>
      </section>
      <section v-else class="grp">
        <h3 class="section-title">{{ t('settings.profile.title') }}</h3>
        <label class="field">
          <span class="field-label">{{ t('settings.profile.yourName') }}</span>
          <input v-model="name" class="input" maxlength="60" :placeholder="t('settings.profile.namePlaceholder')" @blur="saveName" @keydown.enter="saveName" />
        </label>
      </section>

      <section class="grp">
        <h3 class="section-title">{{ t('settings.appearance.title') }}</h3>
        <!-- Phones: language is chosen here / on the Account page (desktop: flags in the top bar). -->
        <LanguageMenuItem v-if="isMobile" class="lang-item" />
        <div class="line">
          <span>{{ t('settings.appearance.theme') }}</span>
          <Segmented :model-value="settings.settings.theme" :options="themeOptions" :label="t('settings.appearance.theme')" @update:model-value="(v) => settings.update({ theme: v })" />
        </div>
        <div class="line">
          <span>{{ t('settings.appearance.weekStartsOn') }}</span>
          <Segmented
            :model-value="weekStart"
            :options="weekStartOptions"
            :label="t('settings.appearance.weekStartsOn')"
            @update:model-value="(v) => settings.update({ weekStartsOn: +v })"
          />
        </div>
        <div class="line">
          <span>{{ t('settings.appearance.timeFormat') }}</span>
          <Segmented
            :model-value="settings.settings.timeFormat"
            :options="[{ value: '12h', label: '1:00 PM' }, { value: '24h', label: '13:00' }]"
            :label="t('settings.appearance.timeFormat')"
            @update:model-value="(v) => settings.update({ timeFormat: v })"
          />
        </div>
      </section>

      <section class="grp">
        <h3 class="section-title">{{ t('settings.tasks.title') }}</h3>
        <label class="line">
          <span>{{ t('settings.tasks.defaultCalendar') }}</span>
          <select class="select narrow" :value="collections.defaultCalendarId" @change="settings.update({ defaultCalendarId: ($event.target).value })">
            <option v-for="c in collections.sortedCalendars" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
      </section>

      <section class="grp">
        <h3 class="section-title">{{ t('settings.reminders.title') }}</h3>
        <label class="line">
          <span>{{ t('settings.reminders.taskReminders') }}<small>{{ notifyHint }}</small></span>
          <input type="checkbox" class="switch" :checked="settings.settings.remindersEnabled" @change="toggleReminders(($event.target).checked)" />
        </label>
        <label class="line">
          <span>{{ t('settings.reminders.defaultForNew') }}</span>
          <select class="select narrow" :value="settings.settings.defaultReminder ?? ''" @change="setDefaultReminder(($event.target).value)">
            <option value="">{{ t('settings.reminders.none') }}</option>
            <option v-for="o in REMINDER_OPTIONS" :key="o.value" :value="o.value">{{ reminderLabel(o.value) }}</option>
          </select>
        </label>
      </section>

      <section v-if="!installed" class="grp">
        <h3 class="section-title">{{ t('app.install.button') }}</h3>
        <template v-if="canInstall">
          <p class="note">{{ t('settings.install.note') }}</p>
          <button type="button" class="btn btn-primary install-btn" @click="install"><MonitorDown />{{ t('settings.install.button') }}</button>
        </template>
        <p v-else-if="ios" class="note">
          <template v-for="(p, i) in iosParts" :key="i"><strong v-if="p.strong">{{ p.text }}</strong><template v-else>{{ p.text }}</template></template>
        </p>
        <p v-else class="note">{{ t('settings.install.browserMenu') }}</p>
      </section>

      <section class="grp">
        <h3 class="section-title">{{ t('settings.data.title') }}</h3>
        <p v-if="cloudEnabled" class="note">{{ t('settings.data.cloudNote', { count: tasks.count }) }}</p>
        <p v-else class="note">{{ t('settings.data.localNote', { count: tasks.count }) }}</p>
        <div class="btns">
          <button type="button" class="btn btn-secondary" @click="exportData"><Download />{{ t('settings.data.export') }}</button>
          <button v-if="!cloudEnabled" type="button" class="btn btn-secondary" @click="fileInput?.click()"><Upload />{{ t('settings.data.importBackup') }}</button>
          <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="importData" />
        </div>
        <button type="button" class="btn btn-ghost danger" :disabled="!tasks.count" @click="eraseAll">{{ t('settings.data.deleteAllButton') }}</button>
      </section>

      <section v-if="cloudEnabled" class="grp">
        <button type="button" class="btn btn-secondary signout" @click="doSignOut"><LogOut />{{ t('auth.signOut') }}</button>
      </section>

      <section class="grp">
        <h3 class="section-title">{{ t('settings.shortcuts.title') }}</h3>
        <ul class="keys">
          <li><span class="kbd">N</span> {{ t('settings.shortcuts.newTask') }}</li>
          <li><span class="kbd">/</span> {{ t('settings.shortcuts.search') }}</li>
          <li><span class="kbd">T</span> {{ t('settings.shortcuts.goToday') }}</li>
          <li><span class="kbd">←</span><span class="kbd">→</span> {{ t('settings.shortcuts.prevNext') }}</li>
          <li><span class="kbd">M</span><span class="kbd">W</span><span class="kbd">D</span><span class="kbd">A</span> {{ t('settings.shortcuts.calendarViews') }}</li>
          <li><span class="kbd">Alt</span>+<span class="kbd">↑</span><span class="kbd">↓</span> {{ t('settings.shortcuts.reorder') }}</li>
        </ul>
      </section>
    </div>
  </Modal>
</template>

<style scoped>
.settings { display: grid; gap: var(--space-6); }
.grp { display: grid; gap: var(--space-3); }
.lang-item { margin: 0 calc(var(--space-3) * -1); }
.line { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); flex-wrap: wrap; }
.line > span { display: grid; font-weight: var(--weight-medium); }
.line small { font-weight: var(--weight-regular); color: var(--text-3); font-size: var(--text-xs); }
.narrow { width: auto; min-width: 160px; }
.install-btn { justify-self: start; }
.signout { justify-self: start; color: var(--danger-text); }
.note { font-size: var(--text-sm); color: var(--text-2); }
.btns { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.danger { color: var(--danger); justify-self: start; }
.keys { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; font-size: var(--text-sm); color: var(--text-2); }
.keys li { display: flex; align-items: center; gap: 4px; }
.keys .kbd:last-of-type { margin-right: 6px; }
.switch {
  appearance: none;
  position: relative;
  width: 40px;
  height: 24px;
  border-radius: 12px;
  background: var(--border-strong);
  cursor: pointer;
  transition: background var(--dur) var(--ease);
  flex-shrink: 0;
}
.switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: var(--shadow-sm); transition: transform var(--dur) var(--ease-out); }
.switch:checked { background: var(--primary); }
.switch:checked::after { transform: translateX(16px); }
@media (max-width: 767px) { .keys { display: none; } .grp:last-child { display: none; } }
</style>
