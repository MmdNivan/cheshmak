// ─── چرخه‌ی حیات وب ( online/offline، visibilitychange/pagehide، پشته‌ی Back ) ─

import type { BackHandler, LifecyclePort, Unsubscribe } from '../../core/ports/lifecycle'

interface BackEntry {
  id: number
  handler: BackHandler
}

/** پشته‌ی LIFO برای دکمه‌ی بازگشت؛ مستقل از مرورگر تا در تست و Capacitor یکسان باشد */
export function createBackStack() {
  const stack: BackEntry[] = []
  let seq = 0

  return {
    register(handler: BackHandler): Unsubscribe {
      const id = ++seq
      stack.push({ id, handler })
      return () => {
        const idx = stack.findIndex((entry) => entry.id === id)
        if (idx !== -1) stack.splice(idx, 1)
      }
    },

    /** آخرین handler ثبت‌شده اول اجرا می‌شود؛ true یعنی مصرف شد */
    dispatch(): boolean {
      for (let i = stack.length - 1; i >= 0; i--) {
        try {
          if (stack[i].handler()) return true
        } catch {
          /* خطای یک handler نباید دکمه‌ی بازگشت یا بقیه‌ی پشته را قفل کند */
        }
      }
      return false
    },

    size(): number {
      return stack.length
    },
  }
}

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
