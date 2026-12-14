import { describe, expect, it } from 'vitest'
import { SchemaVersionError } from '../../core/errors'
import type { StateRepository } from '../../core/ports/storage'
import { createStore } from './appStore'
import { createStatePersistence } from './statePersistence'

describe('appStore + statePersistence', () => {
  it('loads initial state, marks loaded, and flushes debounced saves on demand', async () => {
    let saved: { count: number } | null = null
    const repo: StateRepository<{ count: number }> = {
      load: async () => ({ count: 3 }),
      save: async (s) => { saved = s },
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo, undefined, 10_000)

    expect(store.isLoaded()).toBe(false)
    await persistence.init()
    expect(store.isLoaded()).toBe(true)
    expect(store.getState()).toEqual({ count: 3 })

    // بدون تغییر، flush نباید save اضافه صدا بزند
    await persistence.flushSave()
    expect(saved).toBeNull()

    store.setState({ count: 4 })
    persistence.scheduleSave()
    expect(persistence.hasPendingSave()).toBe(true)
    expect(saved).toBeNull()

    await persistence.flushSave()
    expect(persistence.hasPendingSave()).toBe(false)
    expect(saved).toEqual({ count: 4 })
  })

  it('keeps dirty flag when repository.save fails so a later flush retries', async () => {
    let fail = true
    let saved: { count: number } | null = null
    const repo: StateRepository<{ count: number }> = {
      load: async () => ({ count: 1 }),
      save: async (s) => {
        if (fail) throw new Error('disk full')
        saved = s
      },
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo, undefined, 10_000)
    await persistence.init()

    store.setState({ count: 2 })
    persistence.scheduleSave()
    await persistence.flushSave()
    expect(persistence.hasPendingSave()).toBe(true)
    expect(saved).toBeNull()

    fail = false
    await persistence.flushSave()
    expect(persistence.hasPendingSave()).toBe(false)
    expect(saved).toEqual({ count: 2 })
  })

  it('records loadError on the store when repository reports SchemaVersionError', async () => {
    const err = new SchemaVersionError(3, 2)
    const repo: StateRepository<{ count: number }> = {
      load: async () => ({ count: 0 }),
      save: async () => {},
      get lastLoadError() { return err },
      get isReadOnly() { return true },
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo)
    await persistence.init()
    expect(store.getLoadError()).toBe(err)
  })
})
