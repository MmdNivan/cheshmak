// ─── store خالص TypeScript ( کاملاً مستقل از React و ذخیره‌سازی ) ──────────────

export type StateListener = () => void

export interface Store<TState> {
  getState(): TState
  setState(next: TState): void
  isLoaded(): boolean
  markLoaded(): void
  subscribe(listener: StateListener): () => void
}

export function createStore<TState>(initial: TState): Store<TState> {
  let state: TState = initial
  let loaded = false
  const listeners = new Set<StateListener>()

  function emit(): void {
    for (const l of listeners) l()
  }

  return {
    getState: () => state,

    setState(next: TState): void {
      state = next
      emit()
    },

    isLoaded: () => loaded,

    markLoaded(): void {
      if (loaded) return
      loaded = true
      emit()
    },

    subscribe(listener: StateListener): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
