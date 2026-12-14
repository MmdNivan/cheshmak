// ─── اعلان‌های وب ( Web Notification API؛ بدون زمان‌بندی سیستم‌عامل ) ─────────

import type {
  NotificationPermission,
  NotificationPort,
  ReminderItem,
  ScheduledReminder,
} from '../../core/ports/notifications'

export function createWebNotifications(): NotificationPort {
  const canNotify = (): boolean => typeof Notification !== 'undefined'

  return {
    canNotify,

    supportsScheduling: () => false,

    async permission(): Promise<NotificationPermission> {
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

    async schedule(_item: ScheduledReminder): Promise<void> {
      // وب زمان‌بندی بومی سیستم‌عامل ندارد؛ reminderService از مسیر show استفاده می‌کند
    },

    async cancel(_id: number): Promise<void> {
      // وب یادآوری را در سیستم‌عامل ثبت نمی‌کند؛ لغو امن و بدون خطا است
    },

    async getPendingIds(): Promise<number[]> {
      return []
    },
  }
}
