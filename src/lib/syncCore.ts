// ─── جریان همگام‌سازی به‌صورت خالص؛ شبکه و state از بیرون تزریق می‌شوند ───────────
// این بخش در تست بدون مرورگر اجرا می‌شود. sync.ts پوسته‌ی واقعی آن است.

import { AuthError, ConflictError, NotFoundError } from './github'
import { mergeStates, normalize, sameData } from './merge'
import type { AppState } from './types'

export interface SyncPorts {
  /** state فعلی محلی */
  getLocal: () => AppState
  /** state ادغام‌شده را جایگزین می‌کند */
  apply: (s: AppState) => void
  /** فایل دور را می‌خواند؛ NotFoundError اگر نیست */
  read: () => Promise<{ content: string; sha: string }>
  /** فایل دور را می‌نویسد؛ ConflictError اگر عوض شده */
  write: (json: string, sha: string | undefined) => Promise<{ sha: string }>
}

export type SyncOutcome =
  | { kind: 'noop' } // دور همان داده را دارد
  | { kind: 'pushed' } // داده‌ی محلی ( ادغام‌شده ) بالا رفت
  | { kind: 'failed'; message: string }

export const MAX_ATTEMPTS = 3

/** متن خطا برای نمایش */
export function describeError(e: unknown): string {
  if (e instanceof ConflictError) return 'نسخه‌ی روی گیت‌هاب هم‌زمان عوض شد؛ دوباره تلاش کن'
  if (e instanceof NotFoundError) return 'فایل داده نیست'
  if (e instanceof AuthError) return 'توکن یا دسترسی به ریپو درست نیست'
  if (e instanceof TypeError) return 'اینترنت در دسترس نیست'
  if (e instanceof SyntaxError) return 'فایل داده روی گیت‌هاب معتبر نیست'
  return e instanceof Error ? e.message : 'خطای ناشناخته'
}

/**
 * یک دور کامل: pull → merge → push. در تعارض تا MAX_ATTEMPTS بار دوباره می‌شود.
 */
export async function runSync(ports: SyncPorts): Promise<SyncOutcome> {
  let sha: string | undefined
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let remote: AppState | null = null
    try {
      const file = await ports.read()
      sha = file.sha
      remote = normalize(JSON.parse(file.content))
    } catch (e) {
      if (!(e instanceof NotFoundError)) return { kind: 'failed', message: describeError(e) }
      sha = undefined // فایل نیست؛ ساخته می‌شود
    }

    const local = ports.getLocal()
    const merged = remote ? mergeStates(local, remote) : local
    ports.apply(merged)

    if (remote && sameData(remote, merged)) return { kind: 'noop' }

    try {
      sha = (await ports.write(JSON.stringify(merged), sha)).sha
      return { kind: 'pushed' }
    } catch (e) {
      if (e instanceof ConflictError && attempt < MAX_ATTEMPTS) continue
      return { kind: 'failed', message: describeError(e) }
    }
  }
  return { kind: 'failed', message: 'بعد از چند تلاش هم‌زمانی حل نشد' }
}
