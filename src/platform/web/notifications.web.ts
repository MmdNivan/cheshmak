// ─── اعلان‌های وب ( Web Notification API ) ────────────────────────────────────

import type { NotificationPermission, NotificationPort, ReminderItem } from '../../core/ports/notifications'

export function createWebNotifications(): NotificationPort {
  const canNotify = (): boolean => typeof Notification !== 'undefined'

  return {
    canNotify,

    permission(): NotificationPermission {
      return canNotify() ? Notification.permission : 'unsupported'
    },

    async requestPermission(): Promise<NotificationPermission> {
      if (!canNotify()) return 'unsupported'
      try {
        return await Notification.requestPermission()
      } catch {
        return Notification.permission
      }
    },

    show(item: ReminderItem): void {
      if (!canNotify() || Notification.permission !== 'granted') return
      try {
        const n = new Notification(item.title, {
          body: item.body,
          tag: item.key,
          lang: 'fa',
          dir: 'rtl',
        })
        n.onclick = () => {
          window.focus()
          n.close()
        }
      } catch {
        /* برخی مرورگرها در حالت خاص اجازه‌ی ساخت Notification نمی‌دهند */
      }
    },
  }
}
