import { describe, expect, it } from 'vitest'
import { SchemaVersionError } from '../../core/errors'
import type { StateRepository } from '../../core/ports/storage'
import { createStore } from './appStore'
import { createStatePersistence } from './statePersistence'

function deferred<T = void>() {
  let resolve!: (value: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('appStore + statePersistence', () => {
  it('loads initial state once (single-flight init) and flushes debounced saves on demand', async () => {
    let loadCalls = 0
    let saved: { count: number } | null = null
    const repo: StateRepository<{ count: number }> = {
      load: async () => {
        loadCalls++
        return { count: 3 }
      },
      save: async (s) => { saved = s },
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo, undefined, 10_000)

    expect(store.isLoaded()).toBe(false)
    await Promise.all([persistence.init(), persistence.init()])
    expect(loadCalls).toBe(1)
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

  it('serializes overlapping saves so an older slow write can never overwrite a newer state', async () => {
    const firstStarted = deferred()
    const firstGate = deferred()
    const order: number[] = []
    let latestSaved: { count: number } | null = null

    const repo: StateRepository<{ count: number }> = {
      load: async () => ({ count: 0 }),
      save: async (s) => {
        order.push(s.count)
        if (s.count === 1) {
          firstStarted.resolve()
          await firstGate.promise
        }
        latestSaved = s
      },
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo, undefined, 10_000)
    await persistence.init()

    // شروع ذخیره‌ی نسخه‌ی ۱ که عمداً کند است
    store.setState({ count: 1 })
    persistence.scheduleSave()
    const p1 = persistence.flushSave()
    await firstStarted.promise

    // حین انجام نوشتن ۱، نسخه‌ی ۲ می‌رسد و flush می‌شود
    store.setState({ count: 2 })
    persistence.scheduleSave()
    const p2 = persistence.flushSave()
    await Promise.resolve()

    // نوشتن ۲ نباید قبل از اتمام نوشتن ۱ اجرا شود
    expect(order).toEqual([1])
    firstGate.resolve()
    await Promise.all([p1, p2])

    expect(order).toEqual([1, 2])
    expect(latestSaved).toEqual({ count: 2 })
  })

  it('keeps dirty flag, rejects flushSave, and does not block subsequent queued writes when a save fails', async () => {
    let failNext = true
    const saved: number[] = []
    const repo: StateRepository<{ count: number }> = {
      load: async () => ({ count: 1 }),
      save: async (s) => {
        if (failNext) {
          failNext = false
          throw new Error('disk full')
        }
        saved.push(s.count)
      },
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo, undefined, 10_000)
    await persistence.init()

    store.setState({ count: 2 })
    persistence.scheduleSave()
    await expect(persistence.flushSave()).rejects.toThrow('disk full')
    expect(persistence.hasPendingSave()).toBe(true)
    expect(saved).toEqual([])

    // تلاش بعدی در صف قفل نمی‌شود و مقدار تازه را ذخیره می‌کند
    failNext = false
    store.setState({ count: 3 })
    persistence.scheduleSave()
    await persistence.flushSave()
    expect(persistence.hasPendingSave()).toBe(false)
    expect(saved).toEqual([3])
  })

  it('does not produce an unhandled rejection when a debounced background save fails', async () => {
    const repo: StateRepository<{ count: number }> = {
      load: async () => ({ count: 1 }),
      save: async () => { throw new Error('disk full') },
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo, undefined, 10)
    await persistence.init()

    store.setState({ count: 2 })
    persistence.scheduleSave()
    await new Promise((r) => setTimeout(r, 40))
    expect(persistence.hasPendingSave()).toBe(true)
  })

  it('allows retrying init after a failed load instead of returning the same rejected promise forever', async () => {
    let failLoad = true
    const repo: StateRepository<{ count: number }> = {
      load: async () => {
        if (failLoad) throw new Error('storage temporarily unavailable')
        return { count: 8 }
      },
      save: async () => {},
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo, undefined, 10_000)

    await expect(persistence.init()).rejects.toThrow('temporarily unavailable')
    expect(store.isLoaded()).toBe(false)

    failLoad = false
    await persistence.init()
    expect(store.isLoaded()).toBe(true)
    expect(store.getState()).toEqual({ count: 8 })
  })

  it('reloads the real data on retryLoad when the first load could not read storage', async () => {
    let unreadable = true
    const err = new Error('primary unreadable')
    const repo: StateRepository<{ count: number }> = {
      load: async () => (unreadable ? { count: 0 } : { count: 8 }),
      save: async () => {},
      get lastLoadError() { return unreadable ? err : undefined },
      get isReadOnly() { return unreadable },
    }
    const store = createStore({ count: 0 })
    const persistence = createStatePersistence(store, repo, undefined, 10_000)

    await persistence.init()
    expect(store.isLoaded()).toBe(true)
    expect(store.getLoadError()).toBe(err)
    expect(persistence.isReadOnly()).toBe(true)

    unreadable = false
    await persistence.retryLoad()
    expect(store.getLoadError()).toBeUndefined()
    expect(persistence.isReadOnly()).toBe(false)
    expect(store.getState()).toEqual({ count: 8 })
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
