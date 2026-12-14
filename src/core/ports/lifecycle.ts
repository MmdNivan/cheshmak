// ─── قرارداد چرخه‌ی حیات، شبکه و دکمه‌ی بازگشت ( Web / Capacitor ) ─────────────

export interface LifecyclePort {
  isOnline(): boolean
  onOnline(handler: () => void): () => void
  onOffline(handler: () => void): () => void
  /** هنگام بازگشت اپ به پیش‌زمینه ( visibilitychange در وب، appStateChange در اندروید ) */
  onForeground(handler: () => void): () => void
  /** دکمه‌ی بازگشت سخت‌افزاری ( اندروید )؛ برگرداندن true یعنی مصرف شد */
  onBack(handler: () => boolean): () => void
}
