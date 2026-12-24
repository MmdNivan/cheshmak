import { describe, expect, it, vi } from 'vitest'
import type { LifecyclePort } from '../core/ports/lifecycle'
import type { ConfigStore } from '../core/ports/storage'
import type { SyncOutcome } from '../infrastructure/sync/syncRunner'
import { createSyncService } from './syncService'

function memoryConfig(initial: Record<string, string> = {}): ConfigStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(initial))
  return {
    map,
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => { map.set(k, v) },
    remove: async (k) => { map.delete(k) },
  }
}

function fakeLifecycle() {
  let online = true
  const onlineFns = new Set<() => void>()
  const fgFns = new Set<() => void>()
  const bgFns = new Set<() => void>()
  const lifecycle: LifecyclePort = {
    isOnline: () => online,
    onOnline: (h) => { onlineFns.add(h); return () => { onlineFns.delete(h) } },
    onOffline: () => () => {},
    onForeground: (h) => { fgFns.add(h); return () => { fgFns.delete(h) } },
    onBackground: (h) => { bgFns.add(h); return () => { bgFns.delete(h) } },
    onBack: () => () => {},
  }
  return {
    lifecycle,
    triggerOnline: () => { online = true; onlineFns.forEach((f) => f()) },
    triggerForeground: () => { fgFns.forEach((f) => f()) },
    triggerBackground: () => { bgFns.forEach((f) => f()) },
  }
}

const configuredGithub = { 'cheshmak:github': JSON.stringify({ owner: 'u', repo: 'r', token: 't' }) }

describe('createSyncService', () => {
  it('does not sync when github config is missing', async () => {
    let calls = 0
    const svc = createSyncService({
      config: memoryConfig(),
      lifecycle: fakeLifecycle().lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      getState: () => ({}),
      subscribeState: () => () => {},
      hasPendingSave: () => false,
      flushSave: async () => {},
      runSync: async (): Promise<SyncOutcome> => ({ kind: 'noop' }),
    })
    const res = await svc.syncNow()
    expect(res.ok).toBe(false)
    expect(calls).toBe(0)
  })

  it('coalesces concurrent syncNow calls (single-flight) and runs one trailing sync for mid-flight changes', async () => {
    const resolvers: Array<(o: SyncOutcome) => void> = []
    let calls = 0
    let applying = false
    const stateListeners = new Set<() => void>()

    const svc = createSyncService({
      config: memoryConfig(configuredGithub),
      lifecycle: fakeLifecycle().lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      minIntervalMs: 20,
      retryDelayMs: 10,
      getState: () => ({}),
      subscribeState: (fn) => { stateListeners.add(fn); return () => { stateListeners.delete(fn) } },
      isApplyingSync: () => applying,
      hasPendingSave: () => false,
      flushSave: async () => {},
      runSync: () => {
        calls++
        return new Promise<SyncOutcome>((r) => { resolvers.push(r) })
      },
    })

    const p1 = svc.syncNow()
    expect(svc.isSyncing()).toBe(true)
    await vi.waitFor(() => expect(svc.getSnapshot().status).toBe('syncing'))

    // درخواست دوم حین اجرا باعث اجرای هم‌زمان نمی‌شود؛ همان Promise جاری برمی‌گردد
    const p2 = svc.syncNow()
    expect(p2).toBe(p1)
    expect(calls).toBe(1)

    // شروع autoSync هم حین inFlight به همان run وصل می‌شود و listener تغییرات را ثبت می‌کند
    const stop = svc.startAutoSync()
    await Promise.resolve()
    await Promise.resolve()
    expect(svc.isSyncing()).toBe(true)
    expect(calls).toBe(1)

    // تغییر کاربر حین sync ( نه ناشی از apply ) باید پس از پایان دور اول یک دور تکمیلی اجرا کند
    stateListeners.forEach((fn) => fn())

    // apply نتیجه‌ی خود sync نباید حلقه‌ی بی‌نهایت بسازد
    applying = true
    stateListeners.forEach((fn) => fn())
    applying = false

    resolvers.shift()!({ kind: 'pulled' })
    const r1 = await p1
    expect(r1).toEqual({ ok: true, message: 'همگام شد' })
    expect(svc.getSnapshot().status).toBe('ok')

    // صبر کن دور تکمیلی ( trailing rerun ) اجرا شود
    await vi.waitFor(() => expect(calls).toBe(2))
    resolvers.shift()!({ kind: 'pushed' })
    await vi.waitFor(() => expect(svc.isSyncing()).toBe(false))

    // بعد از اتمام دور تکمیلی، دیگر دور اضافه‌ای نباید اجرا شود
    await new Promise((r) => setTimeout(r, 40))
    expect(calls).toBe(2)
    stop()
  })

  it('stops trailing reruns cleanly after dispose', async () => {
    let resolveSync!: (o: SyncOutcome) => void
    let calls = 0
    const stateListeners = new Set<() => void>()

    const svc = createSyncService({
      config: memoryConfig(configuredGithub),
      lifecycle: fakeLifecycle().lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      minIntervalMs: 10,
      retryDelayMs: 10,
      getState: () => ({}),
      subscribeState: (fn) => { stateListeners.add(fn); return () => { stateListeners.delete(fn) } },
      hasPendingSave: () => false,
      flushSave: async () => {},
      runSync: () => {
        calls++
        return new Promise<SyncOutcome>((r) => { resolveSync = r })
      },
    })

    const stop = svc.startAutoSync()
    await vi.waitFor(() => expect(calls).toBe(1))
    stateListeners.forEach((fn) => fn())
    stop()

    resolveSync({ kind: 'noop' })
    await new Promise((r) => setTimeout(r, 40))
    expect(calls).toBe(1)
  })

  it('activates auto-sync dynamically on config save without duplicate subscriptions, guards config changes, and stops on removal', async () => {
    const config = memoryConfig()
    const lc = fakeLifecycle()
    const stateListeners = new Set<() => void>()
    let subscribeCalls = 0

    // بخش ۱: شروع بدون تنظیمات ← ذخیره‌ی تنظیمات بدون رفرش autoSync را فعال می‌کند و subscription تکراری نمی‌سازد
    let syncCalls = 0
    const svc = createSyncService({
      config,
      hasConfig: async () => config.map.has('gh'),
      lifecycle: lc.lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      minIntervalMs: 10,
      retryDelayMs: 10,
      getState: () => ({}),
      subscribeState: (fn) => {
        subscribeCalls++
        stateListeners.add(fn)
        return () => { stateListeners.delete(fn) }
      },
      hasPendingSave: () => false,
      flushSave: async () => {},
      runSync: async () => {
        void syncCalls
        syncCalls++
        return { kind: 'noop' }
      },
    })

    const stop = svc.startAutoSync()
    expect(subscribeCalls).toBe(1)
    await new Promise((r) => setTimeout(r, 25))
    expect(syncCalls).toBe(0)

    config.map.set('gh', 'ok')
    const r1 = await svc.notifyConfigChanged()
    expect(r1.ok).toBe(true)
    expect(syncCalls).toBe(1)
    expect(subscribeCalls).toBe(1)
    stop()

    // بخش ۲: تغییر توکن حین sync ( محافظت configGen + منع اجرای موازی ) و توقف کامل پس از حذف تنظیمات
    const resolvers: Array<(o: SyncOutcome) => void> = []
    let capturedStale: (() => boolean) | null = null
    let controlledCalls = 0
    const svc2 = createSyncService({
      config,
      hasConfig: async () => config.map.has('gh'),
      lifecycle: lc.lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      minIntervalMs: 10,
      retryDelayMs: 10,
      getState: () => ({}),
      subscribeState: () => () => {},
      hasPendingSave: () => false,
      flushSave: async () => {},
      runSync: ({ isStale }) => {
        controlledCalls++
        capturedStale = isStale
        return new Promise<SyncOutcome>((r) => { resolvers.push(r) })
      },
    })

    const stop2 = svc2.startAutoSync()
    config.map.set('gh', 'token-1')
    const pOld = svc2.notifyConfigChanged()
    await vi.waitFor(() => expect(controlledCalls).toBe(1))

    // تغییر توکن حین اجرا: isStale باید true شود و درخواست دوم هم‌زمان اجرا نشود
    config.map.set('gh', 'token-2')
    const pNew = svc2.notifyConfigChanged()
    await Promise.resolve()
    expect(capturedStale!()).toBe(true)
    expect(controlledCalls).toBe(1)

    resolvers.shift()!({ kind: 'stale' })
    expect((await pOld).ok).toBe(false)
    await vi.waitFor(() => expect(controlledCalls).toBe(2))
    expect(capturedStale!()).toBe(false)
    resolvers.shift()!({ kind: 'pushed' })
    const rNew = await pNew
    expect(rNew.ok).toBe(true)

    // حذف تنظیمات: syncهای بعدی ( حتی با online / foreground ) متوقف می‌شوند
    config.map.delete('gh')
    await svc2.notifyConfigChanged()
    expect(svc2.getSnapshot().status).toBe('idle')
    lc.triggerOnline()
    lc.triggerForeground()
    await new Promise((r) => setTimeout(r, 30))
    expect(controlledCalls).toBe(2)

    stop2()
  })

  it('does not run network sync onBackground, but flushes local save and syncs dirty state onForeground', async () => {
    const config = memoryConfig(configuredGithub)
    const lc = fakeLifecycle()
    const stateListeners = new Set<() => void>()
    let flushes = 0
    let syncCalls = 0
    let pending = false

    const svc = createSyncService({
      config,
      lifecycle: lc.lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      minIntervalMs: 60_000,
      retryDelayMs: 10,
      getState: () => ({}),
      subscribeState: (fn) => { stateListeners.add(fn); return () => { stateListeners.delete(fn) } },
      hasPendingSave: () => pending,
      flushSave: async () => { flushes++; pending = false },
      runSync: async () => { syncCalls++; return { kind: 'pushed' } },
    })

    const stop = svc.startAutoSync()
    await vi.waitFor(() => expect(syncCalls).toBe(1))
    await vi.waitFor(() => expect(svc.isSyncing()).toBe(false))
    syncCalls = 0
    flushes = 0

    // تغییر کاربر در اپ + رفتن به پس‌زمینه: در پس‌زمینه sync شبکه‌ای اجرا نمی‌شود
    pending = true
    stateListeners.forEach((fn) => fn())
    lc.triggerBackground()
    await new Promise((r) => setTimeout(r, 30))
    expect(syncCalls).toBe(0)

    // بازگشت به پیش‌زمینه: اول flush محلی و سپس sync شبکه‌ای اجرا می‌شود
    lc.triggerForeground()
    await vi.waitFor(() => expect(flushes).toBe(1))
    await vi.waitFor(() => expect(syncCalls).toBe(1))

    // شکست flushSave هنگام بازگشت به پیش‌زمینه نباید Unhandled Rejection بسازد
    const failingSvc = createSyncService({
      config,
      lifecycle: lc.lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      minIntervalMs: 60_000,
      retryDelayMs: 10,
      getState: () => ({}),
      subscribeState: () => () => {},
      hasPendingSave: () => true,
      flushSave: async () => { throw new Error('disk full') },
      runSync: async () => ({ kind: 'noop' }),
    })
    const stopFailing = failingSvc.startAutoSync()
    await new Promise((r) => setTimeout(r, 20))
    expect(() => lc.triggerForeground()).not.toThrow()
    await new Promise((r) => setTimeout(r, 20))

    stop()
    stopFailing()
  })
  it('does not deadlock sync when reading the github config throws, and recovers once it is readable again', async () => {
    let failConfig = true
    const config = memoryConfig()
    const throwingConfig: ConfigStore = {
      ...config,
      get: async (k) => {
        if (failConfig) throw new Error('storage unreadable')
        return config.get(k)
      },
      set: config.set,
      remove: config.remove,
    }
    let ran = 0
    const svc = createSyncService({
      config: throwingConfig,
      lifecycle: fakeLifecycle().lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      getState: () => ({}),
      subscribeState: () => () => {},
      hasPendingSave: () => false,
      flushSave: async () => {},
      runSync: async (): Promise<SyncOutcome> => {
        ran++
        return { kind: 'noop' }
      },
    })

    // خواندن تنظیمات شکست می‌خورد: sync اجرا نمی‌شود ولی سرویس قفل نمی‌شود
    const res = await svc.syncNow()
    expect(res.ok).toBe(false)
    expect(ran).toBe(0)
    expect(svc.isSyncing()).toBe(false)

    // بعد از رفع مشکل خواندن، sync عادی کار می‌کند
    failConfig = false
    await config.set('cheshmak:github', configuredGithub['cheshmak:github'])
    expect((await svc.syncNow()).ok).toBe(true)
    expect(ran).toBe(1)
  })
})
