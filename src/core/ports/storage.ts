// ─── قراردادهای ذخیره‌سازی ( مستقل از IndexedDB / localStorage / Capacitor ) ──

/** ذخیره‌سازی ساده‌ی کلید-مقدار برای رشته‌ها ( IndexedDB، Preferences، SQLite و ... ) */
export interface KeyValueStore {
  get(key: string): Promise<string | undefined>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/**
 * ذخیره‌سازی تنظیمات و اسرار دستگاه ( مثل توکن گیت‌هاب و یادآورهای ارسال‌شده ).
 * این داده‌ها هرگز وارد state.json یا فایل پشتیبان نمی‌شوند.
 */
export interface ConfigStore {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

/** مخزن بارگذاری و ذخیره‌ی state کل برنامه */
export interface StateRepository<TState = unknown> {
  load(): Promise<TState>
  save(state: TState): Promise<void>
  /** آخرین خطای نرم هنگام بارگذاری ( مثل خراب بودن JSON یا نسخه‌ی جدیدتر ) برای ثبت در لاگر */
  readonly lastLoadError?: unknown
  /** اگر داده‌ی محلی از نسخه‌ی برنامه جدیدتر باشد، نوشتن مسدود می‌شود تا داده تخریب نشود */
  readonly isReadOnly?: boolean
}
