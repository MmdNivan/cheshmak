// ─── مخزن ذخیره و بازیابی AppState روی KeyValueStore + ConfigStore ────────────
// مستقل از IndexedDB و localStorage؛ روی وب و Capacitor یکسان کار می‌کند.
// در صورت خراب بودن JSON یا شکست مایگریشن، داده‌ی خام را برای بازیابی نگه می‌دارد.
// اگر نسخه‌ی داده از برنامه جدیدتر باشد ( SchemaVersionError )، مخزن فقط‌خواندنی
// می‌شود تا هیچ داده‌ای با state خالی بازنویسی نشود.

import { SchemaVersionError } from '../../core/errors'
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
  let readOnly = false

  const safeConfigSet = (key: string, value: string): void => {
    try {
      config.set(key, value)
    } catch (e) {
      options.logger?.warn('نوشتن در ذخیره‌سازی پشتیبان شکست خورد', e)
    }
  }

  return {
    get lastLoadError() {
      return lastLoadError
    },

    get isReadOnly() {
      return readOnly
    },

    async load(): Promise<TState> {
      lastLoadError = undefined
      readOnly = false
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
          safeConfigSet(`${backupKey}:pre-migration`, json)
          try {
            await kv.set(storageKey, JSON.stringify(state))
          } catch (e) {
            options.logger?.warn('ذخیره‌ی داده‌ی مایگریت‌شده شکست خورد', e)
          }
        }
        return state
      } catch (e) {
        lastLoadError = e
        if (e instanceof SchemaVersionError) {
          // داده سالم ولی متعلق به نسخه‌ی جدیدتر است: دست‌نخورده می‌ماند و نوشتن قفل می‌شود
          readOnly = true
          options.logger?.error('نسخه‌ی داده‌ی محلی جدیدتر از این برنامه است؛ ذخیره‌سازی قفل شد', e)
          return options.fallback()
        }
        options.logger?.error('داده‌ی ذخیره‌شده معتبر نبود؛ نسخه‌ی خام محفوظ ماند', e)
        safeConfigSet(corruptKey, json)
        return options.fallback()
      }
    },

    async save(state: TState): Promise<void> {
      if (readOnly) {
        options.logger?.warn('ذخیره به دلیل جدیدتر بودن نسخه‌ی داده‌ی محلی رد شد')
        return
      }
      const json = JSON.stringify(state)
      await kv.set(storageKey, json)
      safeConfigSet(backupKey, json)
    },
  }
}
