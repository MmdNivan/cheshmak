import { describe, expect, it } from 'vitest'
import { ReadOnlyStorageError, SchemaVersionError, StorageError } from '../../core/errors'
import type { ConfigStore, KeyValueStore } from '../../core/ports/storage'
import { migrateAppState } from './migrations'
import { createStateRepository } from './stateRepository'

function memoryStores() {
  const kvMap = new Map<string, string>()
  const cfgMap = new Map<string, string>()
  const kv: KeyValueStore = {
    get: async (k) => kvMap.get(k),
    set: async (k, v) => { kvMap.set(k, v) },
    remove: async (k) => { kvMap.delete(k) },
  }
  const config: ConfigStore = {
    get: async (k) => cfgMap.get(k) ?? null,
    set: async (k, v) => { cfgMap.set(k, v) },
    remove: async (k) => { cfgMap.delete(k) },
  }
  return { kv, config, kvMap, cfgMap }
}

describe('createStateRepository', () => {
  it('returns fallback when both primary and backup stores are empty', async () => {
    const { kv, config } = memoryStores()
    const repo = createStateRepository(kv, config, {
      parse: (raw) => ({ value: Number(raw.value ?? 0) }),
      fallback: () => ({ value: 42 }),
    })
    expect(await repo.load()).toEqual({ value: 42 })
    expect(repo.isReadOnly).toBe(false)
  })

  it('falls back to backup store in kv or legacy ConfigStore if primary kv has no data', async () => {
    const { kv, config } = memoryStores()
    await config.set('cheshmak:backup', JSON.stringify({ value: 7 }))
    const repo = createStateRepository(kv, config, {
      parse: (raw) => ({ value: Number(raw.value ?? 0) }),
      fallback: () => ({ value: 0 }),
    })
    expect(await repo.load()).toEqual({ value: 7 })
  })

  it('preserves corrupt raw data in kv without destroying it and records lastLoadError', async () => {
    const { kv, config } = memoryStores()
    await kv.set('state', '{broken json')
    const repo = createStateRepository(kv, config, {
      parse: (raw) => ({ value: Number(raw.value ?? 0) }),
      fallback: () => ({ value: -1 }),
    })
    expect(await repo.load()).toEqual({ value: -1 })
    expect(repo.lastLoadError).toBeInstanceOf(SyntaxError)
    expect(await kv.get('state:corrupt')).toBe('{broken json')
  })

  it('saves pre-migration backup in kv and persists v1 -> v2 migrated state', async () => {
    const { kv, config, kvMap } = memoryStores()
    const rawV1 = JSON.stringify({
      schemaVersion: 1,
      lists: [{ id: 'inbox', name: 'پیش‌فرض', color: '#8d8d8d', sortOrder: 0, createdAt: 1, updatedAt: 1, deleted: false }],
      tasks: [{ id: 't1', title: 'قدیمی', listId: 'inbox', updatedAt: 500, deleted: true }],
      habits: [],
      occasions: [{ id: 'e1', title: 'تولد', date: '1385-06-22', repeatYear: true, createdAt: 1, updatedAt: 1, deleted: false }],
    })
    await kv.set('state', rawV1)
    const repo = createStateRepository(kv, config, {
      parse: (raw) => ({
        schemaVersion: Number(raw.schemaVersion),
        events: (raw.events as { id: string }[]) ?? [],
        tombstones: (raw.tombstones as Record<string, number>) ?? {},
      }),
      fallback: () => ({ schemaVersion: 2, events: [], tombstones: {} }),
    })
    const loaded = await repo.load()
    expect(loaded.schemaVersion).toBe(2)
    expect(loaded.events.map((e) => e.id)).toEqual(['e1'])
    expect(loaded.tombstones).toEqual({ 'task:t1': 500 })
    expect(await kv.get('cheshmak:backup:pre-migration')).toBe(rawV1)
    const persisted = JSON.parse(kvMap.get('state')!)
    expect(persisted.schemaVersion).toBe(2)
    expect('occasions' in persisted).toBe(false)
    expect(persisted.tombstones).toEqual({ 'task:t1': 500 })
  })

  it('locks repository as read-only on SchemaVersionError so newer local data is never overwritten and readRaw preserves it', async () => {
    const { kv, config, kvMap, cfgMap } = memoryStores()
    const rawFuture = JSON.stringify({ schemaVersion: 9, tasks: [{ id: 'keep' }] })
    await kv.set('state', rawFuture)
    const repo = createStateRepository(kv, config, {
      parse: (raw) => ({ schemaVersion: Number(raw.schemaVersion), value: Number(raw.value ?? 0) }),
      fallback: () => ({ schemaVersion: 2, value: 0 }),
    })

    const loaded = await repo.load()
    expect(loaded).toEqual({ schemaVersion: 2, value: 0 })
    expect(repo.lastLoadError).toBeInstanceOf(SchemaVersionError)
    expect(repo.isReadOnly).toBe(true)
    expect(kvMap.get('state')).toBe(rawFuture)
    expect(await repo.readRaw?.()).toBe(rawFuture)

    // تلاش برای ذخیره روی مخزن قفل‌شده رد می‌شود و هرگز موفقیت کاذب گزارش نمی‌کند
    await expect(repo.save({ schemaVersion: 2, value: 123 })).rejects.toThrow(ReadOnlyStorageError)
    expect(kvMap.get('state')).toBe(rawFuture)
    expect(await kv.get('cheshmak:backup')).toBeUndefined()
    expect(cfgMap.get('cheshmak:backup')).toBeUndefined()
  })

  it('does not throw out of load() when both primary and backup reads fail, and locks the repository as unreadable', async () => {
    const kv: KeyValueStore = {
      get: async (k) => {
        if (k === 'state') throw new StorageError('primary unreadable')
        throw new StorageError('backup unreadable')
      },
      set: async () => {},
      remove: async () => {},
    }
    const repo = createStateRepository(kv, memoryStores().config, {
      parse: (raw) => ({ value: Number(raw.value ?? 0) }),
      fallback: () => ({ value: -1 }),
    })

    expect(await repo.load()).toEqual({ value: -1 })
    expect(repo.lastLoadError).toBeInstanceOf(StorageError)
    expect(repo.isReadOnly).toBe(true)
  })

  it('treats an unreadable primary as unknown data: no writes until the data can be read again', async () => {
    const { kv, config, kvMap } = memoryStores()
    await kv.set('state', JSON.stringify({ value: 7 }))
    let primaryUnreadable = true
    const flaky: KeyValueStore = {
      get: async (k) => {
        if (k === 'state' && primaryUnreadable) throw new StorageError('primary unreadable')
        return kvMap.get(k)
      },
      set: async (k, v) => { kvMap.set(k, v) },
      remove: async (k) => { kvMap.delete(k) },
    }
    const repo = createStateRepository(flaky, config, {
      parse: (raw) => ({ value: Number(raw.value ?? 0) }),
      fallback: () => ({ value: -1 }),
    })

    const loaded = await repo.load()
    expect(loaded).toEqual({ value: -1 })
    expect(repo.isReadOnly).toBe(true)
    expect(repo.lastLoadError).toBeInstanceOf(StorageError)

    // تا وقتی داده‌ی موجود قابل خواندن نیست، هیچ نوشته‌ای جای آن را نمی‌گیرد
    await expect(repo.save({ value: 123 })).rejects.toThrow(ReadOnlyStorageError)
    expect(kvMap.get('state')).toBe(JSON.stringify({ value: 7 }))

    // بعد از رفع مشکل خواندن، بارگذاری دوباره قفل را باز می‌کند و داده‌ی واقعی را برمی‌گرداند
    primaryUnreadable = false
    expect(await repo.load()).toEqual({ value: 7 })
    expect(repo.isReadOnly).toBe(false)
  })

  it('readRaw does not throw when the backup read fails after an unreadable primary', async () => {
    const kv: KeyValueStore = {
      get: async (k) => {
        if (k === 'state') throw new StorageError('primary unreadable')
        throw new StorageError('backup unreadable')
      },
      set: async () => {},
      remove: async () => {},
    }
    const repo = createStateRepository(kv, memoryStores().config, {
      parse: (raw) => ({ value: Number(raw.value ?? 0) }),
      fallback: () => ({ value: -1 }),
    })
    expect(await repo.readRaw?.()).toBeUndefined()
  })
  it('default migrateAppState upgrades v1 state automatically', async () => {
    const { kv, config } = memoryStores()
    await kv.set('state', JSON.stringify({ schemaVersion: 1, tasks: [], occasions: [] }))
    const repo = createStateRepository(kv, config, {
      migrate: migrateAppState,
      parse: (raw) => ({ schemaVersion: Number(raw.schemaVersion) }),
      fallback: () => ({ schemaVersion: 0 }),
    })
    expect(await repo.load()).toEqual({ schemaVersion: 2 })
  })
})
