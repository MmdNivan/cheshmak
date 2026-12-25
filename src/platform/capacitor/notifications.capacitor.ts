// ─── اعلان‌های بومی اندروید: در فاز ۱ هنوز وجود ندارد ──────────────────────────
// تا اعلان بومی ( Phase 2 ) پیاده شود، این پورت صادقانه «پشتیبانی نمی‌شود» گزارش می‌کند.
//
// چرا Web Notification در WebView اندروید به کار نمی‌آید:
// WebView اندروید رفتار یکسانی با Chrome ندارد. بسته به دستگاه و نسخه‌ی WebView یا اصلاً
// `Notification` تعریف نشده، یا تعریف شده ولی بدون اتصال دیباگ به Chrome مجوز نمی‌دهد و
// هیچ اعلانی نشان نمی‌دهد. در هر دو حالت وعده‌ی اعلان به کاربر دروغ است.
// رفتار دقیق روی هر دستگاه باید روی گوشی واقعی سنجیده شود؛ تا آن موقع اپ چیزی قول نمی‌دهد.
// اگر همین آداپتور Web Notification را نگه می‌داشتیم، تنظیمات «مسدود شده ( از تنظیمات
// مرورگر باز کن )» را نشان می‌داد که روی گوشی بی‌معنی است.

import type {
  NotificationPermission,
  NotificationPort,
  ReminderItem,
  ScheduledReminder,
} from '../../core/ports/notifications'

/**
 * آداپتور صادقانه‌ی «اعلان بومی هنوز نیست»: هیچ چیزی نمی‌تواند اعلان نشان دهد.
 * `canNotify` false است تا reminderService هم بدون پرسیدن permission بلافاصله رد شود.
 */
export function createUnsupportedNotifications(): NotificationPort {
  return {
    canNotify: () => false,
    supportsScheduling: () => false,

    async permission(): Promise<NotificationPermission> {
      return 'unsupported'
    },

    async requestPermission(): Promise<NotificationPermission> {
      return 'unsupported'
    },

    show(_item: ReminderItem): void {},

    async schedule(_item: ScheduledReminder): Promise<void> {},

    async cancel(_id: number): Promise<void> {},

    async getPendingIds(): Promise<number[]> {
      return []
    },
  }
}
