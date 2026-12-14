// ─── قرارداد اعلان و یادآور ( Web Notification / Capacitor LocalNotifications ) ─

export type NotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported'

export interface ReminderItem {
  /** یکتا برای هر « موجودیت + تاریخ/موعد » تا تکرار نشود */
  key: string
  title: string
  body: string
  /** زمان هدف به میلی‌ثانیه ( epoch ) */
  at: number
}

export interface NotificationPort {
  canNotify(): boolean
  permission(): NotificationPermission
  requestPermission(): Promise<NotificationPermission>
  /** نمایش فوری یک یادآور */
  show(item: ReminderItem): void
}
