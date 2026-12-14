import { describe, expect, it } from 'vitest'
import type { ConfigStore, KeyValueStore } from '../../core/ports/storage'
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
    get: (k) => cfgMap.get(k) ?? null,
    set: (k, v) => { cfgMap.set(k, v) },
    remove: (k) => { cfgMap.delete(k) },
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
  })

  it('falls back to backup store if primary kv has no data', async () => {
    const { kv, config } = memoryStores()
    config.set('cheshmak:backup', JSON.stringify({ value: 7 }))
    const repo = createStateRepository(kv, config, {
      parse: (raw) => ({ value: Number(raw.value ?? 0) }),
      fallback: () => ({ value: 0 }),
    })
    expect(await repo.load()).toEqual({ value: 7 })
  })

  it('preserves corrupt raw data without destroying it and records lastLoadError', async () => {
    const { kv, config } = memoryStores()
    await kv.set('state', '{broken json')
    const repo = createStateRepository(kv, config, {
      parse: (raw) => ({ value: Number(raw.value ?? 0) }),
      fallback: () => ({ value: -1 }),
    })
    expect(await repo.load()).toEqual({ value: -1 })
    expect(repo.lastLoadError).toBeInstanceOf(SyntaxError)
    expect(config.get('state:corrupt')).toBe('{broken json')
  })

  it('saves pre-migration backup and persists migrated state', async () => {
    const { kv, config, kvMap } = memoryStores()
    const rawV1 = JSON.stringify({ schemaVersion: 1, value: 10 })
    await kv.set('state', rawV1)
    const repo = createStateRepository(kv, config, {
      migrate: (raw) => ({ data: { ...(raw as Record<string, unknown>), schemaVersion: 2, doubled: 20 }, migrated: true }),
      parse: (raw) => ({ schemaVersion: Number(raw.schemaVersion), doubled: Number(raw.doubled) }),
      fallback: () => ({ schemaVersion: 2, doubled: 0 }),
    })
    expect(await repo.load()).toEqual({ schemaVersion: 2, doubled: 20 })
    expect(config.get('cheshmak:backup:pre-migration')).toBe(rawV1)
    expect(JSON.parse(kvMap.get('state')!)).toEqual({ schemaVersion: 2, doubled: 20 })
  })

  it('refuses to overwrite newer schemaVersion data and preserves raw copy', async () => {
    const { kv, config, kvMap } = memoryStores()
    const rawFuture = JSON.stringify({ schemaVersion: 9, value: 99 })
    await kv.set('state', rawFuture)
    const repo = createStateRepository(kv, config, {
      parse: (raw) => ({ schemaVersion: Number(raw.schemaVersion), doubled: Number(raw.doubled ?? 0) }),
      fallback: () => ({ schemaVersion: 1, doubled: 0 }),
    })
    expect(await repo.load()).toEqual({ schemaVersion: 1, doubled: 0 })
    expect(repo.lastLoadError).toBeInstanceOf(Error)
    expect(config.get('state:corrupt')).toBe(rawFuture)
    expect(kvMap.get('state')).toBe(rawFuture)
  })
})
