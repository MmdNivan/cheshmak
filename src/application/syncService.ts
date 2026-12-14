// ─── سرویس همگام‌سازی خودکار ( مستقل از React و جزئیات GitHub/DOM ) ────────────
// زمان‌بندی: هنگام شروع، بعد از تغییرات محلی ( حداکثر هر ۶۰ ثانیه )،
// هنگام اتصال دوباره به اینترنت و هنگام بازگشت اپ به پیش‌زمینه.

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
  getState(): TState
  subscribeState(listener: () => void): () => void
  hasPendingSave(): boolean
  flushSave(): Promise<void>
  runSync(): Promise<SyncOutcome>
}

export function createSyncService<TState>(deps: SyncServiceDeps<TState>): SyncService {
  const configKey = deps.configKey ?? 'cheshmak:github'
  const minIntervalMs = deps.minIntervalMs ?? 60_000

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

  let busy = false

  const syncNow = async (options: { silent?: boolean } = {}): Promise<{ ok: boolean; message: string }> => {
    if (!hasConfig()) return { ok: false, message: 'گیت‌هاب تنظیم نشده' }
    if (busy) return { ok: false, message: 'همگام‌سازی در جریان است' }

    busy = true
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
      busy = false
    }
  }

  return {
    getSnapshot: () => snap,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    isSyncing: () => busy,
    syncNow,

    startAutoSync() {
      if (!hasConfig()) return () => {}
      let timer: ReturnType<typeof setTimeout> | undefined
      let last = 0
      let disposed = false

      const schedule = (reason: 'startup' | 'change' | 'online' | 'foreground') => {
        if (disposed) return
        clearTimeout(timer)
        const wait = reason === 'change' ? Math.max(0, minIntervalMs - (Date.now() - last)) : 0
        timer = setTimeout(() => {
          if (disposed) return
          if (deps.hasPendingSave() || busy) {
            schedule(reason)
            return
          }
          last = Date.now()
          void syncNow({ silent: reason === 'startup' })
        }, wait)
      }

      // همگام‌سازی اولیه بدون صدازدن sync اضافه بعد از apply
      last = Date.now()
      void syncNow({ silent: true })

      const unsubState = deps.subscribeState(() => {
        // تغییرات ناشی از خود sync یا بازیابی، sync جدید زمان‌بندی نمی‌کنند
        if (!busy) schedule('change')
      })
      const unsubOnline = deps.lifecycle.onOnline(() => schedule('online'))
      const unsubFg = deps.lifecycle.onForeground(() => {
        if (Date.now() - last >= minIntervalMs) schedule('foreground')
      })

      return () => {
        disposed = true
        clearTimeout(timer)
        unsubState()
        unsubOnline()
        unsubFg()
      }
    },
  }
}
