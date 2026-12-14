import { describe, expect, it, vi } from 'vitest'
import type { LifecyclePort } from '../core/ports/lifecycle'
import type { ConfigStore } from '../core/ports/storage'
import type { SyncOutcome } from '../infrastructure/sync/syncRunner'
import { createSyncService } from './syncService'

function memoryConfig(initial: Record<string, string> = {}): ConfigStore {
  const map = new Map(Object.entries(initial))
  return {
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => { map.set(k, v) },
    remove: async (k) => { map.delete(k) },
  }
}

function fakeLifecycle() {
  let online = true
  const onlineFns = new Set<() => void>()
  const fgFns = new Set<() => void>()
  const lifecycle: LifecyclePort = {
    isOnline: () => online,
    onOnline: (h) => { onlineFns.add(h); return () => { onlineFns.delete(h) } },
    onOffline: () => () => {},
    onForeground: (h) => { fgFns.add(h); return () => { fgFns.delete(h) } },
    onBackground: () => () => {},
    onBack: () => () => {},
  }
  return {
    lifecycle,
    triggerOnline: () => { online = true; onlineFns.forEach((f) => f()) },
    triggerForeground: () => { fgFns.forEach((f) => f()) },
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
      runSync: async (): Promise<SyncOutcome> => { calls++; return { kind: 'noop' } },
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
})
