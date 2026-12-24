// ─── تست integration مسیر بازیابی بکاپ با Persistence و Repository واقعی ────────
// هدف: اثبات اینکه Restore فقط وقتی موفق اعلام می‌شود که state بازیابی‌شده واقعاً
// روی مخزن نوشته شده و با بارگذاری دوباره ( ساخت Repository جدید ) همان state برمی‌گردد.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBackupService, type BackupServiceDeps } from '../application/backupService'
import { createStore } from '../application/state/appStore'
import { createStatePersistence } from '../application/state/statePersistence'
import { StorageError } from '../core/errors'
import type { ConfigStore, KeyValueStore } from '../core/ports/storage'
import { makeTask } from '../features/tasks/domain/types'
import { migrateAppState } from '../infrastructure/storage/migrations'
import { createStateRepository } from '../infrastructure/storage/stateRepository'
import { normalizeAppState } from './state/mergeStates'
import { emptyState } from './state/rootReducer'
import type { AppState } from './state/types'

function memoryKv() {
  const map = new Map<string, string>()
  let failSets = 0
  const kv: KeyValueStore & { failNextSets(n: number): void } = {
    get: async (k) => map.get(k),
    set: async (k, v) => {
      if (failSets > 0) {
        failSets--
        throw new StorageError('دیسک پر است')
      }
      map.set(k, v)
    },
    remove: async (k) => { map.delete(k) },
    failNextSets: (n) => { failSets = n },
  }
  return kv
}

function memoryConfig(): ConfigStore {
  const map = new Map<string, string>()
  return {
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => { map.set(k, v) },
    remove: async (k) => { map.delete(k) },
  }
}

/** همان سیم‌کشی bootstrap.ts برای مسیر Restore، با مخزن حافظه‌ای */
function setup(kv: KeyValueStore, config: ConfigStore) {
  const newRepo = () =>
    createStateRepository<AppState>(kv, config, {
      storageKey: 'state',
      backupKey: 'cheshmak:backup',
      migrate: migrateAppState,
      parse: normalizeAppState,
      fallback: emptyState,
    })
  const store = createStore<AppState>(emptyState())
  const persistence = createStatePersistence<AppState>(store, newRepo(), undefined, 400)

  const parseBackup: BackupServiceDeps<AppState>['parseBackup'] = (raw) => {
    const { data } = migrateAppState(raw)
    if (!Array.isArray(data.tasks)) throw new Error('bad file')
    return normalizeAppState(data)
  }

  const restore = (payload: unknown) =>
    createBackupService<AppState>({
      backup: { exportText: async () => {}, importText: async () => JSON.stringify(payload) },
      getCurrentState: store.getState,
      parseBackup,
      applyState: store.setState,
      saveState: persistence.saveImmediate,
    }).restoreBackup()

  return { store, persistence, newRepo, restore }
}

const withTask = (id: string, title: string, updatedAt: number): AppState => ({
  ...emptyState(),
  tasks: [makeTask({ id, title, updatedAt })],
})

const taskIds = (s: AppState) => s.tasks.map((t) => t.id)

afterEach(() => {
  vi.useRealTimers()
})

describe('restore backup through real persistence and repository', () => {
  it('durably persists the restored state even when nothing is dirty, and it survives a reload', async () => {
    const { store, persistence, newRepo, restore } = setup(memoryKv(), memoryConfig())
    await persistence.init()
    const initial = withTask('t-old', 'قدیمی', 5)
    await persistence.saveImmediate(initial)
    store.setState(initial)
    expect(persistence.hasPendingSave()).toBe(false)

    const res = await restore(withTask('t-new', 'بازیابی‌شده', 9))

    expect(res).toEqual({ ok: true })
    expect(taskIds(store.getState())).toEqual(['t-new'])
    expect(taskIds(await newRepo().load())).toEqual(['t-new'])
  })

  it('a pending debounced save of the old state cannot resurrect it after restore (timers and queue drained, then reloaded)', async () => {
    vi.useFakeTimers()
    const { store, persistence, newRepo, restore } = setup(memoryKv(), memoryConfig())
    await persistence.init()
    const initial = withTask('t-old', 'قدیمی', 5)
    await persistence.saveImmediate(initial)
    store.setState(initial)

    // ویرایشی که فقط زمان‌بندی شده و debounce آن هنوز تمام نشده است
    store.setState({ ...initial, tasks: [...initial.tasks, makeTask({ id: 't-edit', title: 'ذخیره‌نشده' })] })
    persistence.scheduleSave()
    expect(persistence.hasPendingSave()).toBe(true)

    const restored = withTask('t-new', 'بازیابی‌شده', 9)
    expect(await restore(restored)).toEqual({ ok: true })

    // تمام تایمرها و صف را اجرا می‌کنیم
    await vi.advanceTimersByTimeAsync(5_000)

    expect(persistence.hasPendingSave()).toBe(false)
    expect(taskIds(store.getState())).toEqual(['t-new'])
    expect(taskIds(await newRepo().load())).toEqual(['t-new'])
  })

  it('keeps the previous in-memory and on-disk data when the durable write of the restored state fails', async () => {
    const kv = memoryKv()
    const { store, persistence, newRepo, restore } = setup(kv, memoryConfig())
    await persistence.init()
    const initial = withTask('t-old', 'قدیمی', 5)
    await persistence.saveImmediate(initial)
    store.setState(initial)

    kv.failNextSets(1)
    const res = await restore(withTask('t-new', 'بازیابی‌شده', 9))

    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.message).toMatch(/ناموفق/)
    expect(taskIds(store.getState())).toEqual(['t-old'])
    expect(taskIds(await newRepo().load())).toEqual(['t-old'])
  })
})
