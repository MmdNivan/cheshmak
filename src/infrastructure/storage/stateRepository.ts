// ─── مخزن ذخیره و بازیابی AppState روی KeyValueStore + ConfigStore ────────────
// مستقل از IndexedDB و localStorage؛ روی وب و Capacitor یکسان کار می‌کند.
// بکاپ‌های حجیم JSON در KeyValueStore ذخیره می‌شوند ( با fallback خواندن از ConfigStore برای کاربران قدیمی ).
// در صورت خراب بودن JSON یا شکست مایگریشن، داده‌ی خام برای بازیابی نگه داشته می‌شود.
// اگر نسخه‌ی داده از برنامه جدیدتر باشد ( SchemaVersionError )، مخزن فقط‌خواندنی
// می‌شود تا هیچ داده‌ای با state خالی بازنویسی نشود.

import { ReadOnlyStorageError, SchemaVersionError } from '../../core/errors'
import type { LoggerPort } from '../../core/ports/logger'
import type { ConfigStore, KeyValueStore, StateRepository } from '../../core/ports/storage'
import { migrateAppState } from './migrations'

export interface StateParser<TState> {
  (raw: Record<string, unknown>): TState
}

export interface StateRepositoryOptions<TState> {
  /** کلید اصلی در KeyValueStore ( پیش‌فرض: state — هم‌نام با نسخه‌ی قبلی چشمک ) */
  storageKey?: string
  /** کلید پشتیبان در KeyValueStore ( با fallback خواندن از ConfigStore برای سازگاری قدیمی ) */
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

  const safeKvSet = async (key: string, value: string): Promise<void> => {
    try {
      await kv.set(key, value)
    } catch (e) {
      options.logger?.warn('نوشتن در ذخیره‌سازی پشتیبان شکست خورد', e)
    }
  }

  const readRaw = async (): Promise<string | undefined> => {
    try {
      const primary = await kv.get(storageKey)
      if (primary) return primary
    } catch (e) {
      options.logger?.error('خواندن متن خام از ذخیره‌سازی اصلی شکست خورد', e)
    }
    try {
      const kvBackup = await kv.get(backupKey)
      if (kvBackup) return kvBackup
      return (await config.get(backupKey)) ?? undefined
    } catch (e) {
      options.logger?.error('خواندن متن خام از ذخیره‌سازی پشتیبان شکست خورد', e)
      return undefined
    }
  }

  return {
    get lastLoadError() {
      return lastLoadError
    },

    get isReadOnly() {
      return readOnly
    },

    readRaw,

    async load(): Promise<TState> {
      lastLoadError = undefined
      readOnly = false
      let json: string | undefined
      let primaryReadFailed = false
      try {
        json = await kv.get(storageKey)
      } catch (e) {
        primaryReadFailed = true
        lastLoadError = e
        options.logger?.error('خواندن از ذخیره‌سازی اصلی شکست خورد', e)
      }

      if (!json) {
        try {
          const kvBackup = await kv.get(backupKey)
          if (!kvBackup) {
            const legacyBackup = await config.get(backupKey)
            if (legacyBackup) json = legacyBackup
          } else {
            json = kvBackup
          }
        } catch (e) {
          lastLoadError = e
          options.logger?.error('خواندن از ذخیره‌سازی پشتیبان شکست خورد', e)
        }
      }

      // داده‌ی اصلی خوانده نشد و نسخه‌ی پشتیبان هم داده‌ای نداشت: وضعیت داده نامعلوم است و
      // نباید با «کاربر هنوز داده‌ای ندارد» یکی گرفته شود. تا بارگذاری دوباره، نوشتن قفل می‌ماند.
      if (!json && primaryReadFailed) {
        readOnly = true
        options.logger?.error('داده‌ی ذخیره‌شده قابل خواندن نبود؛ ذخیره‌سازی قفل شد')
        return options.fallback()
      }

      if (!json) return options.fallback()

      try {
        const parsed: unknown = JSON.parse(json)
        const { data, migrated } = migrate(parsed)
        const state = options.parse(data)
        if (migrated) {
          // قبل از بازنویسی نسخه‌ی مایگریت‌شده، کپی خام قبلی را در KeyValueStore نگه می‌داریم
          await safeKvSet(`${backupKey}:pre-migration`, json)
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
        await safeKvSet(corruptKey, json)
        return options.fallback()
      }
    },

    async save(state: TState): Promise<void> {
      if (readOnly) {
        // resolve بی‌صدا یعنی موفقیت کاذب برای فراخواننده؛ قرارداد این است که نوشتن انجام شده
        throw new ReadOnlyStorageError()
      }
      const json = JSON.stringify(state)
      await kv.set(storageKey, json)
      await safeKvSet(backupKey, json)
    },
  }
}
