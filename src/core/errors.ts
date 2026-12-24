// ─── خطاهای تایپ‌شده‌ی هسته ( مستقل از Infrastructure و Platform ) ─────────────

/** فایل یا منبع درخواست‌شده وجود ندارد ( مثلاً 404 در گیت‌هاب ) */
export class NotFoundError extends Error {
  constructor(message = 'فایل داده در ریپو نیست') {
    super(message)
    this.name = 'NotFoundError'
  }
}

/** نسخه‌ی دور از وقتی خوانده شده تغییر کرده است ( 409 ) */
export class ConflictError extends Error {
  constructor(message = 'نسخه‌ی روی گیت‌هاب تغییر کرده است') {
    super(message)
    this.name = 'ConflictError'
  }
}

/** درخواست معتبر نبود یا قابل پردازش نیست ( 422؛ مثل شاخه‌ی ناموجود یا حجم بیش از حد ) */
export class UnprocessableError extends Error {
  constructor(message = 'درخواست روی گیت‌هاب قابل پردازش نیست') {
    super(message)
    this.name = 'UnprocessableError'
  }
}

/** خطای احراز هویت یا دسترسی ( 401 / 403 ) */
export class AuthError extends Error {
  constructor(message = 'توکن یا دسترسی به ریپو درست نیست') {
    super(message)
    this.name = 'AuthError'
  }
}

/** محدودیت تعداد درخواست گیت‌هاب ( 403 با X-RateLimit-Remaining: 0 یا 429 ) */
export class RateLimitError extends Error {
  readonly resetAt?: number

  constructor(message = 'محدودیت تعداد درخواست گیت‌هاب اعمال شده است؛ کمی بعد دوباره تلاش کن', resetAt?: number) {
    super(message)
    this.name = 'RateLimitError'
    this.resetAt = resetAt
  }
}

/** خطای خواندن یا نوشتن در ذخیره‌سازی محلی */
export class StorageError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'StorageError'
  }
}

/** نوشتن روی مخزنی که قفل شده است ( داده‌ی محلی از نسخه‌ی برنامه جدیدتر است یا قابل خواندن نبود ) */
export class ReadOnlyStorageError extends StorageError {
  constructor(message = 'ذخیره‌سازی قفل است؛ داده‌ی محلی بازنویسی نمی‌شود') {
    super(message)
    this.name = 'ReadOnlyStorageError'
  }
}

/** اتمام مهلت درخواست شبکه ( AbortController timeout ) */
export class TimeoutError extends Error {
  constructor(message = 'درخواست به دلیل کندی یا قطعی اینترنت ناتمام ماند') {
    super(message)
    this.name = 'TimeoutError'
  }
}

/** خطای موقت سمت سرور ( 5xx )؛ نتیجه‌ی عملیات نوشتن ممکن است مبهم باشد */
export class ServerError extends Error {
  readonly status: number

  constructor(status: number, message = 'خطای موقت سرور گیت‌هاب؛ کمی بعد دوباره تلاش کن') {
    super(message)
    this.name = 'ServerError'
    this.status = status
  }
}

/** نسخه‌ی اسکیمای داده از نسخه‌ی پشتیبانی‌شده‌ی این برنامه جدیدتر است */
export class SchemaVersionError extends Error {
  readonly foundVersion: number
  readonly supportedVersion: number

  constructor(foundVersion: number, supportedVersion: number) {
    super(`نسخه‌ی داده (${foundVersion}) جدیدتر از نسخه‌ی برنامه (${supportedVersion}) است`)
    this.name = 'SchemaVersionError'
    this.foundVersion = foundVersion
    this.supportedVersion = supportedVersion
  }
}

/** شکست در مایگریشن داده بدون تخریب نسخه‌ی قبلی */
export class MigrationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'MigrationError'
  }
}
