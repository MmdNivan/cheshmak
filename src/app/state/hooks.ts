// ─── هوک‌های React برای اتصال UI به store و سرویس‌های application ──────────────
// منطق appStore و syncService خالص و بدون React می‌ماند؛ پل React فقط اینجاست.

import { useSyncExternalStore } from 'react'
import type { AppAction } from './types'
import type { AppState } from './types'
import { appRuntime } from '../bootstrap'

export function useAppState(): AppState {
  return useSyncExternalStore(appRuntime.store.subscribe, appRuntime.store.getState, appRuntime.store.getState)
}

export function useSync() {
  return useSyncExternalStore(appRuntime.syncService.subscribe, appRuntime.syncService.getSnapshot, appRuntime.syncService.getSnapshot)
}

export function useDispatch(): (action: AppAction) => void {
  return appRuntime.dispatch
}
