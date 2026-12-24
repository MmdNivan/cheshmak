// ─── لایه‌ی پایداری state: بارگذاری اولیه، ذخیره‌ی debounce، صف سریال و flush ──

import type { LoggerPort } from '../../core/ports/logger'
import type { StateRepository } from '../../core/ports/storage'
import type { Store } from './appStore'

export interface StatePersistence<TState> {
  /** بارگذاری اولیه ( تک‌وعده‌ای: فراخوانی هم‌زمان فقط یک بار load اجرا می‌کند؛ بعد از شکست قابل تکرار ) */
  init(): Promise<void>
  /** بارگذاری دوباره‌ی داده‌ها روی store ( برای دکمه‌ی «تلاش مجدد» پس از خطای خواندن ) */
  retryLoad(): Promise<void>
  /** آیا مخزن از نوشتن منع شده است؟ ( داده‌ی ذخیره‌شده قابل اعتماد خوانده نشده یا از نسخه‌ی جدیدتر است ) */
  isReadOnly(): boolean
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
    // در مخزن قفل‌شده ( داده‌ی نسخه‌ی جدیدتر یا نخواندنی ) dirty می‌ماند و چیزی نوشته نمی‌شود؛
    // UI عادی در این حالت نمایش داده نمی‌شود، ولی flush های پس‌زمینه نباید خطای unhandled بسازند
    if (repository.isReadOnly) return queue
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

  /** اعمال نتیجه‌ی بارگذاری روی store؛ مشترک بین init و retryLoad */
  async function applyLoad(): Promise<void> {
    const loaded = await repository.load()
    store.setLoadError(repository.lastLoadError)
    if (repository.lastLoadError) {
      logger?.error('خطا در بارگذاری اولیه‌ی داده‌ها', repository.lastLoadError)
    }
    store.setState(loaded)
    store.markLoaded()
    dirty = false
    clearTimeout(saveTimer)
    saveTimer = undefined
  }

  return {
    init(): Promise<void> {
      if (store.isLoaded()) return Promise.resolve()
      if (initPromise) return initPromise
      initPromise = applyLoad().finally(() => {
        // بعد از پایان ( موفق یا ناموفق ) ذخیره می‌شود تا load دوباره اجرا شود؛
        // تا وقتی در جریان است فراخوانی هم‌زمان همان وعده را می‌گیرد ( single-flight )
        initPromise = null
      })
      return initPromise
    },

    /** بارگذاری دوباره‌ی داده‌ها بعد از رفع خطای خواندن ( دکمه‌ی «تلاش مجدد» ) */
    async retryLoad(): Promise<void> {
      await queue
      await applyLoad()
    },

    isReadOnly(): boolean {
      return repository.isReadOnly === true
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
