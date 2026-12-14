// ─── چرخه‌ی حیات وب ( online/offline، visibilitychange ) ──────────────────────

import type { LifecyclePort } from '../../core/ports/lifecycle'

export function createWebLifecycle(): LifecyclePort {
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
      const listener = () => {
        if (document.visibilityState === 'visible') handler()
      }
      document.addEventListener('visibilitychange', listener)
      return () => document.removeEventListener('visibilitychange', listener)
    },

    onBack() {
      return () => {}
    },
  }
}
