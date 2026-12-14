// ─── قرارداد بررسی به‌روزرسانی برنامه ( PWA Service Worker / APK ) ─────────────

export interface UpdatePort {
  /** آیا به‌روزرسانی جدید آماده‌ی اعمال است؟ */
  subscribeUpdateReady(handler: () => void): () => void
  /** اعمال به‌روزرسانی ( در وب: فعال‌سازی SW و رفرش ) */
  applyUpdate(): Promise<void>
}
