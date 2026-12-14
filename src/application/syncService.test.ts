import { describe, expect, it } from 'vitest'
import type { LifecyclePort } from '../core/ports/lifecycle'
import type { ConfigStore } from '../core/ports/storage'
import type { SyncOutcome } from '../infrastructure/sync/syncRunner'
import { createSyncService } from './syncService'

function memoryConfig(initial: Record<string, string> = {}): ConfigStore {
  const map = new Map(Object.entries(initial))
  return {
    get: (k) => map.get(k) ?? null,
    set: (k, v) => { map.set(k, v) },
    remove: (k) => { map.delete(k) },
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
    onBack: () => () => {},
  }
  return {
    lifecycle,
    triggerOnline: () => { online = true; onlineFns.forEach((f) => f()) },
    triggerForeground: () => { fgFns.forEach((f) => f()) },
  }
}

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

  it('updates snapshot on success and prevents concurrent sync calls', async () => {
    let resolveSync!: (o: SyncOutcome) => void
    let calls = 0
    const svc = createSyncService({
      config: memoryConfig({ 'cheshmak:github': JSON.stringify({ owner: 'u', repo: 'r', token: 't' }) }),
      lifecycle: fakeLifecycle().lifecycle,
      logger: { debug() {}, warn() {}, error() {} },
      getState: () => ({}),
      subscribeState: () => () => {},
      hasPendingSave: () => false,
      flushSave: async () => {},
      runSync: () => {
        calls++
        return new Promise<SyncOutcome>((r) => { resolveSync = r })
      },
    })

    const p1 = svc.syncNow()
    expect(svc.isSyncing()).toBe(true)
    expect(svc.getSnapshot().status).toBe('syncing')

    const p2 = await svc.syncNow()
    expect(p2.ok).toBe(false)
    expect(calls).toBe(1)

    resolveSync({ kind: 'pushed' })
    const r1 = await p1
    expect(r1).toEqual({ ok: true, message: 'همگام شد' })
    expect(svc.getSnapshot().status).toBe('ok')
    expect(svc.getSnapshot().lastSyncAt).toBeGreaterThan(0)
  })
})
