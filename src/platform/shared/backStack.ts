// ─── پشته‌ی LIFO برای دکمه‌ی بازگشت؛ مشترک بین وب و Capacitor ─────────────────
// کاملاً خالص و مستقل از مرورگر و پلاگین‌ها: آداپتور وب آن را با history و
// آداپتور اندروید با رویداد backButton سیستم‌عامل به یک قرارداد واحد وصل می‌کنند.

import type { BackHandler, Unsubscribe } from '../../core/ports/lifecycle'

interface BackEntry {
  id: number
  handler: BackHandler
}

export function createBackStack() {
  const stack: BackEntry[] = []
  let seq = 0

  return {
    register(handler: BackHandler): Unsubscribe {
      const id = ++seq
      stack.push({ id, handler })
      let removed = false
      return () => {
        // حذف چندباره و حذف handler در حین اجرا باید امن باشد
        if (removed) return
        removed = true
        const idx = stack.findIndex((entry) => entry.id === id)
        if (idx !== -1) stack.splice(idx, 1)
      }
    },

    /** آخرین handler ثبت‌شده اول اجرا می‌شود؛ true یعنی رویداد Back مصرف شد */
    dispatch(): boolean {
      // روی اسنپ‌شات حرکت می‌کنیم تا حذف‌شدن handlerها در حین اجرا، اندیس‌ها را جابجا نکند
      const snapshot = [...stack]
      for (let i = snapshot.length - 1; i >= 0; i--) {
        const entry = snapshot[i]
        // entryای که توسط handler بالاتر حذف شده دیگر اجرا نمی‌شود
        if (!entry || !stack.includes(entry)) continue
        try {
          if (entry.handler()) return true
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
