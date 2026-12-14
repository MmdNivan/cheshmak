// ─── به‌روزرسانی وب ( PWA Service Worker ) ────────────────────────────────────
// service worker نسخه‌ی تازه را install می‌کند و در وضعیت waiting می‌گذارد؛
// مستقیم به وضعیت SW گوش می‌دهیم ( hook پلاگین در نسخه‌ی ۲ رخداد waiting را از دست می‌دهد ).

import type { UpdatePort } from '../../core/ports/updates'

export function createWebUpdates(): UpdatePort {
  return {
    subscribeUpdateReady(handler) {
      if (!('serviceWorker' in navigator)) return () => {}

      let cancelled = false
      const cleanupFns: (() => void)[] = []

      void (async () => {
        const reg = await navigator.serviceWorker.getRegistration()
        if (cancelled || !reg) return

        if (reg.waiting) {
          handler()
          return
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing
          installing?.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller && !cancelled) {
              handler()
            }
          })
        })

        const check = () => void reg.update().catch(() => {})
        const hourly = setInterval(check, 30 * 60 * 1000)
        const first = setTimeout(check, 20_000)
        check()
        cleanupFns.push(() => {
          clearInterval(hourly)
          clearTimeout(first)
        })
      })()

      return () => {
        cancelled = true
        for (const fn of cleanupFns) fn()
      }
    },

    async applyUpdate() {
      if (!('serviceWorker' in navigator)) {
        window.location.reload()
        return
      }
      const reg = await navigator.serviceWorker.getRegistration()
      reg?.waiting?.postMessage({ type: 'SKIP_WAITING' })
      navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
      setTimeout(() => window.location.reload(), 3000)
    },
  }
}
