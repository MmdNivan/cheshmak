// ─── store خالص TypeScript ( کاملاً مستقل از React و ذخیره‌سازی ) ──────────────

export type StateListener = () => void

export interface Store<TState> {
  getState(): TState
  setState(next: TState): void
  isLoaded(): boolean
  markLoaded(): void
  /** شمارنده‌ی تغییرات؛ برای تشخیص تغییرات محلی */
  getStateVersion(): number
  /** آخرین خطای بارگذاری اولیه ( مثل SchemaVersionError ) در صورت وجود */
  getLoadError(): unknown
  setLoadError(error: unknown): void
  subscribe(listener: StateListener): () => void
}

export function createStore<TState>(initial: TState): Store<TState> {
  let state = initial
  let loaded = false
  let version = 0
  let loadError: unknown
  const listeners = new Set<StateListener>()

  function emit(): void {
    for (const l of listeners) l()
  }

  return {
    getState: () => state,

    setState(next: TState): void {
      state = next
      version++
      emit()
    },

    isLoaded: () => loaded,

    markLoaded(): void {
      if (loaded) return
      loaded = true
      emit()
    },

    getStateVersion: () => version,

    getLoadError: () => loadError,

    setLoadError(error: unknown): void {
      loadError = error
    },

    subscribe(listener: StateListener): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
