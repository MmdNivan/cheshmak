import { describe, expect, it } from 'vitest'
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

    store.setState({ count: 4 })
    persistence.scheduleSave()
    expect(persistence.hasPendingSave()).toBe(true)
    expect(saved).toBeNull()

    await persistence.flushSave()
    expect(persistence.hasPendingSave()).toBe(false)
    expect(saved).toEqual({ count: 4 })
  })
})
