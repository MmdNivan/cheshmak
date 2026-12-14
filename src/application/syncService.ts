// ─── سرویس همگام‌سازی خودکار ( مستقل از React و جزئیات GitHub/DOM ) ────────────
// الگوی single-flight با صفِ دورِ بعدی ( trailing rerun ):
// اگر حین اجرای sync تغییری رخ دهد یا درخواست تازه‌ای برسد، هم‌زمان sync دوم
// اجرا نمی‌شود و به‌جایش بلافاصله پس از پایان sync فعلی یک دور تکمیلی زمان‌بندی می‌شود.

import type { LifecyclePort } from '../core/ports/lifecycle'
import type { LoggerPort } from '../core/ports/logger'
import type { ConfigStore } from '../core/ports/storage'
import type { SyncOutcome } from '../infrastructure/sync/syncRunner'

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error'

export interface SyncSnapshot {
  status: SyncStatus
  message: string
  /** زمان آخرین همگام‌سازی موفق ( میلی‌ثانیه )؛ 0 = هرگز */
  lastSyncAt: number
}

export interface SyncService {
  getSnapshot(): SyncSnapshot
  subscribe(listener: () => void): () => void
  isSyncing(): boolean
  syncNow(options?: { silent?: boolean }): Promise<{ ok: boolean; message: string }>
  /** شروع همگام‌سازی خودکار پس از بارگذاری اولیه‌ی داده‌ها */
  startAutoSync(): () => void
}

export interface SyncServiceDeps<TState> {
  config: ConfigStore
  lifecycle: LifecyclePort
  logger: LoggerPort
  configKey?: string
  minIntervalMs?: number
  /** فاصله‌ی بررسی مجدد وقتی ذخیره‌ی محلی هنوز در جریان است */
  retryDelayMs?: number
  getState(): TState
  subscribeState(listener: () => void): () => void
  /** آیا تغییر فعلی store ناشی از apply کردن نتیجه‌ی همین sync است؟ */
  isApplyingSync?: () => boolean
  hasPendingSave(): boolean
  flushSave(): Promise<void>
  runSync(): Promise<SyncOutcome>
}

export function createSyncService<TState>(deps: SyncServiceDeps<TState>): SyncService {
  const configKey = deps.configKey ?? 'cheshmak:github'
  const minIntervalMs = deps.minIntervalMs ?? 60_000
  const retryDelayMs = deps.retryDelayMs ?? 500

  let snap: SyncSnapshot = { status: 'idle', message: '', lastSyncAt: 0 }
  const listeners = new Set<() => void>()

  const setSnap = (p: Partial<SyncSnapshot>) => {
    snap = { ...snap, ...p }
    for (const l of listeners) l()
  }

  const hasConfig = (): boolean => {
    const raw = deps.config.get(configKey)
    if (!raw) return false
    try {
      const parsed = JSON.parse(raw) as { owner?: string; repo?: string; token?: string }
      return Boolean(parsed.owner && parsed.repo && parsed.token)
    } catch {
      return false
    }
  }

  let inFlight: Promise<{ ok: boolean; message: string }> | null = null
  let rerunRequested = false
  let onSettled: (() => void) | null = null

  const execute = async (options: { silent?: boolean }): Promise<{ ok: boolean; message: string }> => {
    setSnap({ status: 'syncing', message: '' })
    try {
      const outcome = await deps.runSync()
      if (outcome.kind === 'failed') {
        setSnap({ status: 'error', message: outcome.message })
        if (!options.silent) deps.logger.warn('همگام‌سازی ناموفق بود', outcome.message)
        return { ok: false, message: outcome.message }
      }
      const message = outcome.kind === 'noop' ? 'به‌روز' : 'همگام شد'
      setSnap({ status: 'ok', message, lastSyncAt: Date.now() })
      return { ok: true, message }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'خطای ناشناخته'
      setSnap({ status: 'error', message })
      if (!options.silent) deps.logger.warn('همگام‌سازی ناموفق بود', e)
      return { ok: false, message }
    } finally {
      inFlight = null
      if (rerunRequested) {
        rerunRequested = false
        onSettled?.()
      }
    }
  }

  const syncNow = (options: { silent?: boolean } = {}): Promise<{ ok: boolean; message: string }> => {
    if (!hasConfig()) return Promise.resolve({ ok: false, message: 'گیت‌هاب تنظیم نشده' })
    if (inFlight) {
      rerunRequested = true
      return inFlight
    }
    rerunRequested = false
    inFlight = execute(options)
    return inFlight
  }

  return {
    getSnapshot: () => snap,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    isSyncing: () => inFlight !== null,
    syncNow,

    startAutoSync() {
      if (!hasConfig()) return () => {}
      let timer: ReturnType<typeof setTimeout> | undefined
      let last = 0
      let disposed = false
      let dirty = false

      const schedule = (reason: 'startup' | 'change' | 'online' | 'foreground' | 'rerun') => {
        if (disposed) return
        if (reason === 'change' || reason === 'rerun') dirty = true
        clearTimeout(timer)
        const wait = reason === 'change' || reason === 'rerun'
          ? Math.max(retryDelayMs, minIntervalMs - (Date.now() - last))
          : 0
        timer = setTimeout(() => {
          if (disposed) return
          if (inFlight) {
            rerunRequested = true
            return
          }
          if (deps.hasPendingSave()) {
            // به‌جای چرخه‌ی فشرده‌ی صفر میلی‌ثانیه، با وقفه‌ی کوتاه منتظر اتمام ذخیره می‌مانیم
            timer = setTimeout(() => schedule('rerun'), retryDelayMs)
            return
          }
          dirty = false
          last = Date.now()
          void syncNow({ silent: reason === 'startup' })
        }, wait)
      }

      onSettled = () => {
        if (!disposed && (dirty || deps.hasPendingSave())) {
          schedule('rerun')
        }
      }

      // همگام‌سازی اولیه بدون صدازدن sync اضافه بعد از apply
      last = Date.now()
      void syncNow({ silent: true })

      const unsubState = deps.subscribeState(() => {
        if (deps.isApplyingSync?.()) return
        // تغییرات کاربر حین sync پرچم dirty را روشن می‌کند تا پس از اتمام، دور بعدی اجرا شود
        if (inFlight) {
          dirty = true
          rerunRequested = true
          return
        }
        schedule('change')
      })
      const unsubOnline = deps.lifecycle.onOnline(() => schedule('online'))
      const unsubFg = deps.lifecycle.onForeground(() => {
        if (Date.now() - last >= minIntervalMs) schedule('foreground')
      })

      return () => {
        disposed = true
        onSettled = null
        rerunRequested = false
        dirty = false
        clearTimeout(timer)
        unsubState()
        unsubOnline()
        unsubFg()
      }
    },
  }
}
