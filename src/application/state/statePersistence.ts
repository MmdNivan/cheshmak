// ─── لایه‌ی پایداری state: بارگذاری اولیه، ذخیره‌ی debounce، صف سریال و flush ──

import type { LoggerPort } from '../../core/ports/logger'
import type { StateRepository } from '../../core/ports/storage'
import type { Store } from './appStore'

export interface StatePersistence<TState> {
  /** بارگذاری اولیه ( تک‌وعده‌ای: فراخوانی هم‌زمان فقط یک بار load اجرا می‌کند ) */
  init(): Promise<void>
  scheduleSave(): void
  flushSave(): Promise<void>
  hasPendingSave(): boolean
  /** جایگزینی مستقیم در مخزن ( برای بازیابی پشتیبان ) پس از پایان نوشتن‌های در صف */
  saveImmediate(state: TState): Promise<void>
}

export function createStatePersistence<TState>(
  store: Store<TState>,
  repository: StateRepository<TState>,
  logger?: LoggerPort,
  debounceMs = 400,
): StatePersistence<TState> {
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let dirty = false
  let writing = 0
  let initPromise: Promise<void> | null = null
  let queue: Promise<void> = Promise.resolve()

  function enqueueWrite(task: () => Promise<void>): Promise<void> {
    writing++
    const run = queue.then(task).finally(() => {
      writing--
    })
    // شکست یک عملیات در صف هرگز عملیات‌های بعدی را متوقف نمی‌کند
    queue = run.catch(() => {})
    return run
  }

  function persistNow(): Promise<void> {
    clearTimeout(saveTimer)
    saveTimer = undefined
    if (!store.isLoaded() || !dirty) return queue
    dirty = false
    return enqueueWrite(async () => {
      try {
        await repository.save(store.getState())
      } catch (e) {
        dirty = true
        logger?.error('ذخیره‌ی state شکست خورد', e)
        throw e
      }
    })
  }

  return {
    init(): Promise<void> {
      if (store.isLoaded()) return Promise.resolve()
      if (initPromise) return initPromise
      initPromise = (async () => {
        const loaded = await repository.load()
        if (repository.lastLoadError) {
          store.setLoadError(repository.lastLoadError)
          logger?.error('خطا در بارگذاری اولیه‌ی داده‌ها', repository.lastLoadError)
        }
        store.setState(loaded)
        store.markLoaded()
        dirty = false
      })()
      return initPromise
    },

    scheduleSave(): void {
      if (!store.isLoaded()) return
      dirty = true
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        void persistNow().catch(() => {})
      }, debounceMs)
    },

    flushSave(): Promise<void> {
      return persistNow()
    },

    hasPendingSave(): boolean {
      return saveTimer !== undefined || dirty || writing > 0
    },

    saveImmediate(state: TState): Promise<void> {
      clearTimeout(saveTimer)
      saveTimer = undefined
      dirty = false
      return enqueueWrite(async () => {
        try {
          await repository.save(state)
        } catch (e) {
          dirty = true
          throw e
        }
      })
    },
  }
}
