// ─── لایه‌ی پایداری state: بارگذاری اولیه، ذخیره‌ی debounce و flush ────────────

import type { LoggerPort } from '../../core/ports/logger'
import type { StateRepository } from '../../core/ports/storage'
import type { Store } from './appStore'

export interface StatePersistence<TState> {
  init(): Promise<void>
  scheduleSave(): void
  flushSave(): Promise<void>
  hasPendingSave(): boolean
  /** جایگزینی مستقیم در مخزن ( برای بازیابی پشتیبان ) */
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

  async function persist(): Promise<void> {
    clearTimeout(saveTimer)
    saveTimer = undefined
    if (!dirty) return
    dirty = false
    try {
      await repository.save(store.getState())
    } catch (e) {
      dirty = true
      logger?.error('ذخیره‌ی state شکست خورد', e)
    }
  }

  return {
    async init(): Promise<void> {
      if (store.isLoaded()) return
      const loaded = await repository.load()
      if (repository.lastLoadError) {
        store.setLoadError(repository.lastLoadError)
        logger?.error('خطا در بارگذاری اولیه‌ی داده‌ها', repository.lastLoadError)
      }
      store.setState(loaded)
      store.markLoaded()
      dirty = false
    },

    scheduleSave(): void {
      if (!store.isLoaded()) return
      dirty = true
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        void persist()
      }, debounceMs)
    },

    async flushSave(): Promise<void> {
      clearTimeout(saveTimer)
      saveTimer = undefined
      if (store.isLoaded() && dirty) await persist()
    },

    hasPendingSave(): boolean {
      return saveTimer !== undefined || dirty
    },

    async saveImmediate(state: TState): Promise<void> {
      clearTimeout(saveTimer)
      saveTimer = undefined
      dirty = false
      await repository.save(state)
    },
  }
}
