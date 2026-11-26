import { createRouter, createWebHistory } from 'vue-router'
import TodayPage from '@/pages/TodayPage.vue'
import { cloudEnabled } from '@/services/supabase'
import { useAuthStore } from '@/stores/auth'
import { t } from '@/i18n'

// Today is the landing page and ships in the main bundle; the rest load on demand.
const routes = [
  { path: '/', redirect: '/today' },
  { path: '/today', name: 'today', component: TodayPage, meta: { titleKey: 'nav.today' } },
  { path: '/tasks', name: 'tasks', component: () => import('@/pages/TasksPage.vue'), meta: { titleKey: 'nav.myTasks' } },
  { path: '/calendar', name: 'calendar', component: () => import('@/pages/CalendarPage.vue'), meta: { titleKey: 'nav.calendar' } },
  { path: '/upcoming', name: 'upcoming', component: () => import('@/pages/UpcomingPage.vue'), meta: { titleKey: 'nav.upcoming' } },
  { path: '/goals', name: 'goals', component: () => import('@/pages/GoalsPage.vue'), meta: { titleKey: 'nav.goals' } },
  { path: '/goals/:id', name: 'goal', component: () => import('@/pages/GoalDetailPage.vue'), meta: { titleKey: 'nav.goal' } },
  { path: '/habits', name: 'habits', component: () => import('@/pages/HabitsPage.vue'), meta: { titleKey: 'nav.habits' } },
  { path: '/completed', name: 'completed', component: () => import('@/pages/CompletedPage.vue'), meta: { titleKey: 'nav.completed' } },
  { path: '/search', name: 'search', component: () => import('@/pages/SearchPage.vue'), meta: { titleKey: 'nav.search' } },
  { path: '/more', name: 'more', component: () => import('@/pages/MorePage.vue'), meta: { titleKey: 'nav.more' } },
  { path: '/account', name: 'account', component: () => import('@/pages/AccountPage.vue'), meta: { titleKey: 'nav.account' } },

  // Authentication (cloud mode)
  {
    path: '/login',
    name: 'login',
    component: () => import('@/pages/auth/LoginPage.vue'),
    meta: { titleKey: 'nav.signIn', auth: true, public: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/pages/auth/RegisterPage.vue'),
    meta: { titleKey: 'nav.createAccount', auth: true, public: true },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: () => import('@/pages/auth/ForgotPasswordPage.vue'),
    meta: { titleKey: 'nav.resetPassword', auth: true, public: true },
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('@/pages/auth/ResetPasswordPage.vue'),
    meta: { titleKey: 'nav.chooseNewPassword', auth: true, public: true },
  },

  { path: '/:pathMatch(.*)*', redirect: '/today' },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach(async (to) => {
  if (!cloudEnabled) {
    // Local-only mode has no accounts.
    return to.meta.auth || to.name === 'account' ? { name: 'today' } : true
  }
  const auth = useAuthStore()
  await auth.init()
  const signedIn = !!auth.user
  if (to.name === 'reset-password') return true // needs the recovery session from the email link
  if (!signedIn && !to.meta.public) return { name: 'login', query: to.fullPath !== '/today' ? { redirect: to.fullPath } : {} }
  if (signedIn && to.meta.auth)
    return { path: typeof to.query.redirect === 'string' && to.query.redirect.startsWith('/') ? to.query.redirect : '/today' }
  return true
})

/** Translated title of a route (shown in the top bar and the browser tab). */
export const routeTitle = (route) => (route?.meta?.titleKey ? t(route.meta.titleKey) : '')

/** Sets the browser tab title; App.vue calls it again when the language changes. */
export function updateDocumentTitle(route = router.currentRoute.value) {
  const title = routeTitle(route)
  document.title = title ? `${title} · Daynest` : 'Daynest'
}

router.afterEach((to) => updateDocumentTitle(to))
