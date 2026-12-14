// ─── قرارداد اعلان و یادآور ( Web Notification / Capacitor LocalNotifications ) ─

export type NotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported'

export interface ReminderItem {
  /** کلید منطقی پایدار برای هر « موجودیت + تاریخ/موعد » تا تکرار نشود */
  key: string
  title: string
  body: string
  /** زمان واقعی هدف به میلی‌ثانیه ( UTC epoch )، مستقل از نمایش تاریخ شمسی */
  at: number
}

export interface ScheduledReminder extends ReminderItem {
  /** شناسه‌ی عددی مثبت ۳۱ بیتی و قطعی برای سیستم‌عامل ( Android PendingIntent ) */
  id: number
}

export interface NotificationPort {
  canNotify(): boolean
  /** آیا پلتفرم زمان‌بندی واقعی در سیستم‌عامل دارد؟ ( وب: false، اندروید: true ) */
  supportsScheduling(): boolean
  permission(): Promise<NotificationPermission>
  requestPermission(): Promise<NotificationPermission>
  /** نمایش فوری یک یادآور ( مسیر وب / بدون زمان‌بندی سیستم‌عامل ) */
  show(item: ReminderItem): Promise<void> | void
  /** زمان‌بندی یادآور در سیستم‌عامل ( در وب no-op ) */
  schedule(item: ScheduledReminder): Promise<void>
  /** لغو امن یادآور زمان‌بندی‌شده؛ اگر شناسه وجود نداشت بدون خطا رد می‌شود */
  cancel(id: number): Promise<void>
  /** فهرست شناسه‌های در صف سیستم‌عامل ( برای پاک‌سازی موارد یتیم پس از ری‌استارت/به‌روزرسانی ) */
  getPendingIds?(): Promise<number[]>
}
