// ─── جریان همگام‌سازی به‌صورت خالص؛ شبکه، ساعت و state از بیرون تزریق می‌شوند ───
// این بخش در تست بدون مرورگر و بدون Capacitor اجرا می‌شود.

import { AuthError, ConflictError, MigrationError, NotFoundError, RateLimitError, SchemaVersionError, UnprocessableError } from '../../core/errors'
import type { MigrationResult } from '../storage/migrations'

export interface SyncCodec<TState> {
  /** اعتبارسنجی نسخه و مایگریشن داده‌ی خام خوانده‌شده از دور */
  migrate(raw: unknown): MigrationResult
  /** تبدیل داده‌ی مایگریت‌شده به ساختار معتبر state */
  normalize(raw: Record<string, unknown>): TState
  /** ادغام دو نسخه‌ی هم‌اسکیما */
  merge(local: TState, remote: TState): TState
  /** آیا دو state از نظر داده یکسان‌اند؟ */
  sameData(a: TState, b: TState): boolean
}

export interface SyncPorts<TState> {
  codec: SyncCodec<TState>
  /** state فعلی محلی */
  getLocal: () => TState
  /** فقط وقتی داده‌ی ادغام‌شده با محلی فرق دارد جایگزین می‌کند */
  apply: (s: TState) => void
  /** فایل دور را می‌خواند؛ NotFoundError اگر نیست */
  read: () => Promise<{ content: string; sha: string }>
  /** فایل دور را می‌نویسد؛ ConflictError اگر عوض شده */
  write: (json: string, sha: string | undefined) => Promise<{ sha: string }>
}

export type SyncOutcome =
  | { kind: 'noop' } // دور همان داده را دارد
  | { kind: 'pulled' } // فقط محلی به‌روز شد؛ نیازی به نوشتن روی دور نبود
  | { kind: 'pushed' } // داده‌ی محلی ( ادغام‌شده یا مایگریت‌شده ) بالا رفت
  | { kind: 'failed'; message: string; error?: unknown }

export const MAX_ATTEMPTS = 3

/** متن خطا برای نمایش */
export function describeError(e: unknown): string {
  if (e instanceof SchemaVersionError) return 'نسخه‌ی داده روی گیت‌هاب جدیدتر از این برنامه است؛ ابتدا برنامه را به‌روزرسانی کن'
  if (e instanceof MigrationError) return 'فایل داده روی گیت‌هاب قابل تبدیل به این نسخه نیست'
  if (e instanceof ConflictError) return 'نسخه‌ی روی گیت‌هاب هم‌زمان عوض شد؛ دوباره تلاش کن'
  if (e instanceof NotFoundError) return 'فایل داده نیست'
  if (e instanceof UnprocessableError) return e.message || 'درخواست روی گیت‌هاب قابل پردازش نیست'
  if (e instanceof RateLimitError) return e.message
  if (e instanceof AuthError) return e.message || 'توکن یا دسترسی به ریپو درست نیست'
  if (e instanceof TypeError) return 'اینترنت در دسترس نیست'
  if (e instanceof SyntaxError) return 'فایل داده روی گیت‌هاب معتبر نیست'
  return e instanceof Error ? e.message : 'خطای ناشناخته'
}

/**
 * یک دور کامل: pull → migrate (با محافظت نسخه) → merge → push.
 * در تعارض 409 تا MAX_ATTEMPTS بار دوباره می‌شود.
 */
export async function runSync<TState>(ports: SyncPorts<TState>): Promise<SyncOutcome> {
  let sha: string | undefined
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let remote: TState | null = null
    let remoteMigrated = false

    try {
      const file = await ports.read()
      sha = file.sha
      const raw: unknown = JSON.parse(file.content)
      const mig = ports.codec.migrate(raw)
      remoteMigrated = mig.migrated
      remote = ports.codec.normalize(mig.data)
    } catch (e) {
      if (!(e instanceof NotFoundError)) return { kind: 'failed', message: describeError(e), error: e }
      sha = undefined // فایل نیست؛ ساخته می‌شود
    }

    const local = ports.getLocal()
    const merged = remote ? ports.codec.merge(local, remote) : local

    // فقط وقتی نتیجه با محلی فرق دارد state را جایگزین می‌کنیم تا ذخیره و رندر اضافه رخ ندهد
    const localChanged = !ports.codec.sameData(local, merged)
    if (localChanged) ports.apply(merged)

    if (remote && !remoteMigrated && ports.codec.sameData(remote, merged)) {
      return localChanged ? { kind: 'pulled' } : { kind: 'noop' }
    }

    try {
      sha = (await ports.write(JSON.stringify(merged), sha)).sha
      return { kind: 'pushed' }
    } catch (e) {
      if (e instanceof ConflictError && attempt < MAX_ATTEMPTS) continue
      return { kind: 'failed', message: describeError(e), error: e }
    }
  }
  return { kind: 'failed', message: 'بعد از چند تلاش هم‌زمانی حل نشد' }
}
