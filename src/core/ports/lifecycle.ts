// ─── قرارداد چرخه‌ی حیات، شبکه و دکمه‌ی بازگشت ( Web / Capacitor ) ─────────────

export type Unsubscribe = () => void

/**
 * برگرداندن true یعنی رویداد Back مصرف شد؛
 * برگرداندن false یعنی به handler قبلی در پشته یا رفتار پیش‌فرض پلتفرم سپرده می‌شود.
 */
export type BackHandler = () => boolean

export interface LifecyclePort {
  isOnline(): boolean
  onOnline(handler: () => void): Unsubscribe
  onOffline(handler: () => void): Unsubscribe
  /** سیگنال بازگشت اپ به پیش‌زمینه ( visibilitychange در وب، appStateChange در اندروید ) */
  onForeground(handler: () => void): Unsubscribe
  /** سیگنال best-effort رفتن به پس‌زمینه؛ تضمینی برای تکمیل عملیات async یا شبکه نیست */
  onBackground(handler: () => void): Unsubscribe
  /** پشته‌ی LIFO: آخرین handler ثبت‌شده اول اجرا می‌شود؛ در نبود مصرف‌کننده، رفتار پیش‌فرض پلتفرم اجرا می‌شود */
  onBack(handler: BackHandler): Unsubscribe
}
