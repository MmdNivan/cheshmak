// ─── هوک‌های React برای اتصال UI به store و سرویس‌های application ──────────────
// منطق appStore، syncService و todayStore خالص و بدون React می‌مانند؛ پل React فقط اینجاست.

import { useSyncExternalStore } from 'react'
import type { ISODate } from '../../core/jalali'
import { appRuntime } from '../bootstrap'
import type { AppAction, AppState } from './types'

export function useAppState(): AppState {
  return useSyncExternalStore(appRuntime.store.subscribe, appRuntime.store.getState, appRuntime.store.getState)
}

export function useSync() {
  return useSyncExternalStore(appRuntime.syncService.subscribe, appRuntime.syncService.getSnapshot, appRuntime.syncService.getSnapshot)
}

export function useToday(): ISODate {
  return useSyncExternalStore(
    appRuntime.todayStore.subscribe,
    appRuntime.todayStore.getToday,
    appRuntime.todayStore.getToday,
  )
}

export function useDispatch(): (action: AppAction) => void {
  return appRuntime.dispatch
}
