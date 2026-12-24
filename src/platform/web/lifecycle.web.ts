// ─── چرخه‌ی حیات وب ( online/offline، visibilitychange/pagehide، پشته‌ی Back ) ─

import type { LifecyclePort } from '../../core/ports/lifecycle'
import { createBackStack } from '../shared/backStack'

export function createWebLifecycle(): LifecyclePort {
  const backStack = createBackStack()

  return {
    isOnline: () => (typeof navigator !== 'undefined' ? navigator.onLine : true),

    onOnline(handler) {
      window.addEventListener('online', handler)
      return () => window.removeEventListener('online', handler)
    },

    onOffline(handler) {
      window.addEventListener('offline', handler)
      return () => window.removeEventListener('offline', handler)
    },

    onForeground(handler) {
      const onVisibility = () => {
        if (document.visibilityState === 'visible') handler()
      }
      document.addEventListener('visibilitychange', onVisibility)
      return () => document.removeEventListener('visibilitychange', onVisibility)
    },

    onBackground(handler) {
      // یکدست‌سازی visibilitychange(hidden) و pagehide تا هر خروج فقط یک سیگنال بدهد
      let signaled = false
      const fire = () => {
        if (signaled) return
        signaled = true
        handler()
      }
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') fire()
        else if (document.visibilityState === 'visible') signaled = false
      }
      const onPageHide = () => fire()
      const onPageShow = () => {
        signaled = false
      }
      document.addEventListener('visibilitychange', onVisibility)
      window.addEventListener('pagehide', onPageHide)
      window.addEventListener('pageshow', onPageShow)
      return () => {
        document.removeEventListener('visibilitychange', onVisibility)
        window.removeEventListener('pagehide', onPageHide)
        window.removeEventListener('pageshow', onPageShow)
      }
    },

    onBack(handler) {
      return backStack.register(handler)
    },
  }
}
