// ─── قراردادهای ذخیره‌سازی ( مستقل از IndexedDB / localStorage / Capacitor ) ──

/** ذخیره‌سازی کلید-مقدار برای داده‌های برنامه و بکاپ‌های محلی ( IndexedDB، Preferences، SQLite و ... ) */
export interface KeyValueStore {
  get(key: string): Promise<string | undefined>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/**
 * ذخیره‌سازی تنظیمات و پرچم‌های غیرمحرمانه‌ی دستگاه ( مثل متادیتای اتصال و تاریخچه‌ی یادآورها ).
 * این داده‌ها هرگز وارد state.json یا فایل پشتیبان نمی‌شوند.
 */
export interface ConfigStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/**
 * ذخیره‌سازی اطلاعات محرمانه‌ی دستگاه ( مثل توکن GitHub ).
 * هرگز وارد state.json، بکاپ یا لاگ نمی‌شود؛ در وب روی localStorage و در اندروید روی ذخیره‌سازی امن مبتنی بر Keystore.
 */
export interface SecretStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/** مخزن بارگذاری و ذخیره‌ی state کل برنامه */
export interface StateRepository<TState = unknown> {
  load(): Promise<TState>
  save(state: TState): Promise<void>
  /** خواندن متن خام ذخیره‌شده بدون parse یا مهاجرت ( برای نجات داده در خطای SchemaVersionError ) */
  readRaw?(): Promise<string | undefined>
  /** آخرین خطای نرم هنگام بارگذاری ( مثل خراب بودن JSON یا نسخه‌ی جدیدتر ) برای ثبت در لاگر */
  readonly lastLoadError?: unknown
  /** اگر داده‌ی محلی از نسخه‌ی برنامه جدیدتر باشد، نوشتن مسدود می‌شود تا داده تخریب نشود */
  readonly isReadOnly?: boolean
}
