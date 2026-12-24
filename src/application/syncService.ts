// ─── سرویس همگام‌سازی خودکار ( مستقل از React و جزئیات GitHub/DOM ) ────────────
// الگوی single-flight با صفِ دورِ بعدی ( trailing rerun ) و محافظت نسل تنظیمات ( configGen ):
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
  /** اطلاع تغییر یا قطع تنظیمات GitHub بدون نیاز به رفرش یا ساخت subscription تکراری */
  notifyConfigChanged(): Promise<{ ok: boolean; message: string }>
  /** شروع همگام‌سازی خودکار پس از بارگذاری اولیه‌ی داده‌ها */
  startAutoSync(): () => void
}

export interface SyncServiceDeps<TState> {
  config: ConfigStore
  /** بررسی اختیاری آماده بودن تنظیمات ( وقتی بخشی از تنظیمات مثل توکن در SecretStore جدا شده است ) */
  hasConfig?: () => Promise<boolean>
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
  /** آیا نسل تنظیمات عوض شده و نباید نتیجه‌ی کهنه اعمال شود؟ */
  runSync(ctx: { isStale: () => boolean }): Promise<SyncOutcome>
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

  const hasConfig = async (): Promise<boolean> => {
    try {
      if (deps.hasConfig) return await deps.hasConfig()
      const raw = await deps.config.get(configKey)
      if (!raw) return false
      try {
        const parsed = JSON.parse(raw) as { owner?: string; repo?: string; token?: string }
        return Boolean(parsed.owner && parsed.repo && parsed.token)
      } catch {
        return false
      }
    } catch (e) {
      // خطای خواندن ذخیره‌سازی یعنی «نمی‌دانیم تنظیم شده یا نه»، نه «تنظیم نشده».
      // سرویس نباید قفل شود؛ فقط این دور sync انجام نمی‌شود و بعداً دوباره بررسی می‌شود.
      deps.logger.warn('خواندن تنظیمات همگام‌سازی شکست خورد', e)
      return false
    }
  }

  let inFlight: Promise<{ ok: boolean; message: string }> | null = null
  let rerunRequested = false
  let configGen = 0
  let changeSeq = 0
  let autoActive = false
  let autoDirty = false
  let onSettled: ((forced?: boolean) => void) | null = null
  let onClearTimer: (() => void) | null = null

  const execute = async (
    options: { silent?: boolean },
    gen: number,
  ): Promise<{ ok: boolean; message: string }> => {
    const startSeq = changeSeq
    setSnap({ status: 'syncing', message: '' })
    try {
      const outcome = await deps.runSync({ isStale: () => gen !== configGen })
      if (gen !== configGen || outcome.kind === 'stale') {
        return { ok: false, message: '' }
      }
      if (outcome.kind === 'failed') {
        setSnap({ status: 'error', message: outcome.message })
        if (!options.silent) deps.logger.warn('همگام‌سازی ناموفق بود', outcome.message)
        return { ok: false, message: outcome.message }
      }
      if (changeSeq === startSeq) autoDirty = false
      const message = outcome.kind === 'noop' ? 'به‌روز' : 'همگام شد'
      setSnap({ status: 'ok', message, lastSyncAt: Date.now() })
      return { ok: true, message }
    } catch (e) {
      if (gen !== configGen) return { ok: false, message: '' }
      const message = e instanceof Error ? e.message : 'خطای ناشناخته'
      setSnap({ status: 'error', message })
      if (!options.silent) deps.logger.warn('همگام‌سازی ناموفق بود', e)
      return { ok: false, message }
    }
  }

  const syncNow = (options: { silent?: boolean } = {}): Promise<{ ok: boolean; message: string }> => {
    if (inFlight) {
      rerunRequested = true
      return inFlight
    }
    let settle!: (result: { ok: boolean; message: string }) => void
    const outer = new Promise<{ ok: boolean; message: string }>((resolve) => {
      settle = resolve
    })
    inFlight = outer
    rerunRequested = false
    const gen = configGen

    void hasConfig()
      .then((ok) => {
        if (!ok) return { ok: false, message: 'گیت‌هاب تنظیم نشده' }
        if (gen !== configGen) return { ok: false, message: '' }
        return execute(options, gen)
      })
      .then((result) => {
        if (inFlight === outer) inFlight = null
        const shouldRerun = rerunRequested
        rerunRequested = false
        settle(result)
        if (shouldRerun) onSettled?.(shouldRerun)
      })

    return outer
  }

  const notifyConfigChanged = async (): Promise<{ ok: boolean; message: string }> => {
    const myGen = ++configGen
    onClearTimer?.()
    const ok = await hasConfig()
    // اگر حین بررسی ناهمگام، تغییر تنظیمات تازه‌تری رسده، این درخواست کهنه است
    if (myGen !== configGen) return { ok: false, message: '' }
    if (!ok) {
      autoActive = false
      autoDirty = false
      setSnap({ status: 'idle', message: '', lastSyncAt: 0 })
      return { ok: true, message: '' }
    }
    autoActive = true
    autoDirty = true
    // اگر sync قبلی هنوز در جریان است، صبر می‌کنیم تمام شود و بعد با نسل تازه یک دور اجرا می‌کنیم
    const prev = inFlight
    if (prev) {
      await prev
      if (myGen !== configGen || inFlight) return { ok: false, message: '' }
    }
    return syncNow()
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
    notifyConfigChanged,

    startAutoSync() {
      let timer: ReturnType<typeof setTimeout> | undefined
      let disposed = false
      let lastBackgroundAt: number | null = null

      const clearScheduled = () => {
        clearTimeout(timer)
        timer = undefined
      }
      onClearTimer = clearScheduled

      const schedule = (reason: 'startup' | 'config' | 'change' | 'online' | 'foreground' | 'rerun') => {
        if (disposed || !autoActive) return
        if (reason === 'change' || reason === 'rerun' || reason === 'config') autoDirty = true
        clearScheduled()
        const wait = reason === 'change' || reason === 'rerun'
          ? Math.max(retryDelayMs, minIntervalMs - (Date.now() - snap.lastSyncAt))
          : 0
        timer = setTimeout(() => {
          if (disposed || !autoActive) return
          if (inFlight) {
            rerunRequested = true
            return
          }
          if (deps.hasPendingSave()) {
            // به‌جای چرخه‌ی فشرده‌ی صفر میلی‌ثانیه، با وقفه‌ی کوتاه منتظر اتمام ذخیره می‌مانیم
            timer = setTimeout(() => schedule('rerun'), retryDelayMs)
            return
          }
          void syncNow({ silent: reason === 'startup' })
        }, wait)
      }

      onSettled = (forced) => {
        if (!disposed && autoActive && (forced || autoDirty || deps.hasPendingSave())) {
          schedule('rerun')
        }
      }

      // شنونده‌ها فقط یک‌بار ثبت می‌شوند؛ تغییر توکن یا ذخیره‌ی تنظیمات subscription تکراری نمی‌سازد
      const unsubState = deps.subscribeState(() => {
        if (disposed || !autoActive || deps.isApplyingSync?.()) return
        changeSeq++
        autoDirty = true
        if (inFlight) {
          rerunRequested = true
          return
        }
        schedule('change')
      })
      const unsubOnline = deps.lifecycle.onOnline(() => {
        if (disposed || !autoActive) return
        if (autoDirty || Date.now() - snap.lastSyncAt >= minIntervalMs) schedule('online')
      })
      const unsubBg = deps.lifecycle.onBackground(() => {
        if (disposed) return
        lastBackgroundAt = Date.now()
      })
      const unsubFg = deps.lifecycle.onForeground(() => {
        if (disposed || !autoActive) return
        const nowMs = Date.now()
        const awayMs = lastBackgroundAt !== null ? nowMs - lastBackgroundAt : minIntervalMs
        lastBackgroundAt = null
        if (deps.hasPendingSave()) void Promise.resolve(deps.flushSave()).catch(() => {})
        if (autoDirty || awayMs >= minIntervalMs || nowMs - snap.lastSyncAt >= minIntervalMs) {
          schedule('foreground')
        }
      })

      const startGen = configGen
      void hasConfig().then((ok) => {
        if (disposed || !ok || startGen !== configGen) return
        autoActive = true
        if (inFlight) {
          rerunRequested = true
          return
        }
        void syncNow({ silent: true })
      })

      return () => {
        disposed = true
        autoActive = false
        onSettled = null
        onClearTimer = null
        rerunRequested = false
        autoDirty = false
        clearScheduled()
        unsubState()
        unsubOnline()
        unsubBg()
        unsubFg()
      }
    },
  }
}
