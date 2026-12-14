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

  async function persist(): Promise<void> {
    clearTimeout(saveTimer)
    saveTimer = undefined
    try {
      await repository.save(store.getState())
    } catch (e) {
      logger?.error('ذخیره‌ی state شکست خورد', e)
    }
  }

  return {
    async init(): Promise<void> {
      if (store.isLoaded()) return
      const loaded = await repository.load()
      if (repository.lastLoadError) {
        logger?.error('خطا در بارگذاری اولیه‌ی داده‌ها', repository.lastLoadError)
      }
      store.setState(loaded)
      store.markLoaded()
    },

    scheduleSave(): void {
      if (!store.isLoaded()) return
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        void persist()
      }, debounceMs)
    },

    async flushSave(): Promise<void> {
      clearTimeout(saveTimer)
      saveTimer = undefined
      if (store.isLoaded()) await persist()
    },

    hasPendingSave(): boolean {
      return saveTimer !== undefined
    },

    async saveImmediate(state: TState): Promise<void> {
      clearTimeout(saveTimer)
      saveTimer = undefined
      await repository.save(state)
    },
  }
}
