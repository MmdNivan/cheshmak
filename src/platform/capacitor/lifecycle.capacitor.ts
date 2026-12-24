// ─── چرخه‌ی حیات بومی اندروید ( دکمه‌ی Back، پیش‌زمینه/پس‌زمینه، شبکه ) ────────────
// قرارداد LifecyclePort را با پلاگین‌های @capacitor/app و @capacitor/network پیاده می‌کند.
// پلاگین‌ها از بیرون تزریق می‌شوند تا این ماژول در Node ( بدون bridge بومی ) تست‌پذیر بماند.

import type { LifecyclePort, Unsubscribe } from '../../core/ports/lifecycle'
import { createBackStack } from '../shared/backStack'
import { subscribeNative } from './nativeListener'

/** زیرمجموعه‌ی لازم از @capacitor/app ( برای تست با fake قابل جایگزینی است ) */
export interface AppPluginLike {
  addListener(eventName: 'appStateChange', listener: (state: { isActive: boolean }) => void): Promise<{ remove(): Promise<void> }>
  addListener(eventName: 'backButton', listener: () => void): Promise<{ remove(): Promise<void> }>
  exitApp(): Promise<void>
}

/** زیرمجموعه‌ی لازم از @capacitor/network */
export interface NetworkPluginLike {
  getStatus(): Promise<{ connected: boolean }>
  addListener(eventName: 'networkStatusChange', listener: (status: { connected: boolean }) => void): Promise<{ remove(): Promise<void> }>
}

export interface CapacitorLifecycleDeps {
  app: AppPluginLike
  network: NetworkPluginLike
  /** وضعیت اولیه‌ی آنلاین تا وقتی که getStatus جواب بدهد ( isOnline هم‌زمان است ) */
  initialOnline?: boolean
  onError?: (e: unknown) => void
}

export function createCapacitorLifecycle(deps: CapacitorLifecycleDeps): LifecyclePort {
  const backStack = createBackStack()
  let online = deps.initialOnline ?? true

  // وضعیت شبکه را هم‌زمان نگه می‌داریم چون isOnline() باید sync جواب بدهد
  void deps.network
    .getStatus()
    .then((s) => {
      online = s.connected
    })
    .catch((e) => deps.onError?.(e))

  /** یک اشتراک مشترک روی networkStatusChange؛ هر caller فقط در Set ثبت می‌شود */
  const onlineListeners = new Set<() => void>()
  const offlineListeners = new Set<() => void>()
  let networkSub: Unsubscribe | null = null
  const ensureNetworkSub = (): void => {
    if (networkSub) return
    networkSub = subscribeNative<{ connected: boolean }>(
      (listener) => deps.network.addListener('networkStatusChange', listener),
      (status) => {
        const was = online
        online = status.connected
        if (was === online) return
        for (const l of online ? onlineListeners : offlineListeners) l()
      },
      deps.onError,
    )
  }
  const releaseNetworkSubIfIdle = (): void => {
    if (onlineListeners.size || offlineListeners.size) return
    networkSub?.()
    networkSub = null
  }

  return {
    isOnline: () => online,

    onOnline(handler): Unsubscribe {
      onlineListeners.add(handler)
      ensureNetworkSub()
      return () => {
        onlineListeners.delete(handler)
        releaseNetworkSubIfIdle()
      }
    },

    onOffline(handler): Unsubscribe {
      offlineListeners.add(handler)
      ensureNetworkSub()
      return () => {
        offlineListeners.delete(handler)
        releaseNetworkSubIfIdle()
      }
    },

    onForeground(handler): Unsubscribe {
      return subscribeNative<{ isActive: boolean }>(
        (listener) => deps.app.addListener('appStateChange', listener),
        (state) => {
          if (state.isActive) handler()
        },
        deps.onError,
      )
    },

    onBackground(handler): Unsubscribe {
      return subscribeNative<{ isActive: boolean }>(
        (listener) => deps.app.addListener('appStateChange', listener),
        (state) => {
          if (!state.isActive) handler()
        },
        deps.onError,
      )
    },

    onBack(handler): Unsubscribe {
      // با اولین ثبت، رفتار پیش‌فرض دکمه‌ی Back غیرفعال می‌شود؛ تا وقتی consumerی هست باید هدایت شود
      const unsubStack = backStack.register(handler)
      let exitOnEmpty: Unsubscribe | null = null
      if (backStack.size() === 1) {
        exitOnEmpty = subscribeNative<void>(
          (listener) => deps.app.addListener('backButton', listener),
          () => {
            // پشته مصرف نکرد ⇒ خروج از اپ ( رفتار پیش‌فرض اندروید که با ثبت listener خاموش شده )
            if (!backStack.dispatch()) void deps.app.exitApp().catch((e) => deps.onError?.(e))
          },
          deps.onError,
        )
      }
      return () => {
        unsubStack()
        // آخرین consumer رفت؛ listener بومی هم آزاد می‌شود تا رفتار پیش‌فرض سیستم برگردد
        if (backStack.size() === 0 && exitOnEmpty) {
          exitOnEmpty()
          exitOnEmpty = null
        }
      }
    },
  }
}
