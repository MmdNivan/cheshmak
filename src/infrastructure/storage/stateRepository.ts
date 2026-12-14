// ─── مخزن ذخیره و بازیابی AppState روی KeyValueStore + ConfigStore ────────────
// مستقل از IndexedDB و localStorage؛ روی وب و Capacitor یکسان کار می‌کند.
// در صورت خراب بودن JSON یا شکست مایگریشن، داده‌ی خام را برای بازیابی نگه می‌دارد.

import type { LoggerPort } from '../../core/ports/logger'
import type { ConfigStore, KeyValueStore, StateRepository } from '../../core/ports/storage'
import { migrateAppState } from './migrations'

export interface StateParser<TState> {
  (raw: Record<string, unknown>): TState
}

export interface StateRepositoryOptions<TState> {
  /** کلید اصلی در KeyValueStore ( پیش‌فرض: state — هم‌نام با نسخه‌ی قبلی چشمک ) */
  storageKey?: string
  /** کلید پشتیبان در ConfigStore ( پیش‌فرض: cheshmak:backup — هم‌نام با نسخه‌ی قبلی ) */
  backupKey?: string
  /** تابع مایگریشن ( پیش‌فرض: migrateAppState ) */
  migrate?: (raw: unknown) => { data: Record<string, unknown>; migrated: boolean }
  /** تبدیل رکورد مایگریت‌شده به AppState معتبر */
  parse: StateParser<TState>
  /** تبدیل AppState به فرمت JSON قابل ذخیره ( اختیاری ) */
  serialize?: (state: TState) => unknown
  /** مقدار پیش‌فرض وقتی هیچ داده‌ای وجود ندارد یا داده خراب است */
  fallback: () => TState
  logger?: LoggerPort
}

export function createStateRepository<TState>(
  kv: KeyValueStore,
  config: ConfigStore,
  options: StateRepositoryOptions<TState>,
): StateRepository<TState> {
  const storageKey = options.storageKey ?? 'state'
  const backupKey = options.backupKey ?? 'cheshmak:backup'
  const corruptKey = `${storageKey}:corrupt`
  const migrate = options.migrate ?? migrateAppState

  let lastLoadError: unknown

  return {
    get lastLoadError() {
      return lastLoadError
    },

    async load(): Promise<TState> {
      lastLoadError = undefined
      let json: string | undefined
      try {
        json = await kv.get(storageKey)
      } catch (e) {
        lastLoadError = e
        options.logger?.error('خواندن از ذخیره‌سازی اصلی شکست خورد', e)
      }

      if (!json) {
        const backup = config.get(backupKey)
        if (backup) json = backup
      }

      if (!json) return options.fallback()

      try {
        const parsed: unknown = JSON.parse(json)
        const { data, migrated } = migrate(parsed)
        const state = options.parse(data)
        if (migrated) {
          // قبل از بازنویسی نسخه‌ی مایگریت‌شده، کپی خام قبلی را نگه می‌داریم
          config.set(`${backupKey}:pre-migration`, json)
          try {
            const toStore = options.serialize ? options.serialize(state) : state
            await kv.set(storageKey, JSON.stringify(toStore))
          } catch (e) {
            options.logger?.warn('ذخیره‌ی داده‌ی مایگریت‌شده شکست خورد', e)
          }
        }
        return state
      } catch (e) {
        lastLoadError = e
        options.logger?.error('داده‌ی ذخیره‌شده معتبر نبود؛ نسخه‌ی خام محفوظ ماند', e)
        config.set(corruptKey, json)
        return options.fallback()
      }
    },

    async save(state: TState): Promise<void> {
      const payload = options.serialize ? options.serialize(state) : state
      const json = JSON.stringify(payload)
      config.set(backupKey, json)
      try {
        await kv.set(storageKey, json)
      } catch (e) {
        options.logger?.error('ذخیره در مخزن اصلی شکست خورد', e)
        throw e
      }
    },
  }
}
