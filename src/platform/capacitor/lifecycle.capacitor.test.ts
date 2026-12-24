import { describe, expect, it, vi } from 'vitest'
import type { ListenerHandle } from './nativeListener'
import {
  createCapacitorLifecycle,
  type AppPluginLike,
  type NetworkPluginLike,
} from './lifecycle.capacitor'

/** پلاگین جعلی که listenerها را نگه می‌دارد و رویدادها را دستی emit می‌کند */
function fakeApp() {
  const stateListeners = new Set<(s: { isActive: boolean }) => void>()
  const backListeners = new Set<() => void>()
  const exitApp = vi.fn(async () => {})
  const addListener = vi.fn((eventName: 'appStateChange' | 'backButton', listener: (e: unknown) => void) => {
    const set = eventName === 'appStateChange' ? (stateListeners as Set<(e: unknown) => void>) : (backListeners as Set<(e: unknown) => void>)
    set.add(listener)
    const handle: ListenerHandle = { remove: async () => { set.delete(listener) } }
    return Promise.resolve(handle)
  })
  const app: AppPluginLike = {
    addListener: addListener as unknown as AppPluginLike['addListener'],
    exitApp,
  }
  return {
    app,
    exitApp,
    addListener,
    stateListeners,
    backListeners,
    emitState(isActive: boolean) {
      for (const l of [...stateListeners]) l({ isActive })
    },
    pressBack() {
      for (const l of [...backListeners]) l()
    },
  }
}

function fakeNetwork(initial = true) {
  let connected = initial
  const listeners = new Set<(s: { connected: boolean }) => void>()
  const network: NetworkPluginLike = {
    getStatus: vi.fn(async () => ({ connected })),
    addListener: vi.fn((_eventName: 'networkStatusChange', listener: (s: { connected: boolean }) => void) => {
      listeners.add(listener)
      return Promise.resolve({ remove: async () => { listeners.delete(listener) } })
    }),
  }
  return {
    network,
    listeners,
    get addListenerCalls() { return (network.addListener as unknown as { mock: { calls: unknown[] } }).mock.calls.length },
    setStatus(c: boolean) {
      connected = c
      for (const l of [...listeners]) l({ connected: c })
    },
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('createCapacitorLifecycle', () => {
  it('routes the hardware back button through the LIFO stack and exits the app when nothing consumes it', async () => {
    const a = fakeApp()
    const lc = createCapacitorLifecycle({ app: a.app, network: fakeNetwork().network })
    await flush()

    const calls: string[] = []
    // nav اول ثبت می‌شود ( پایین پشته ) و sheet بعد از آن ( بالای پشته )
    lc.onBack(() => {
      calls.push('nav')
      return false
    })
    const unsubSheet = lc.onBack(() => {
      calls.push('sheet')
      return true
    })
    await flush()
    expect(a.backListeners.size).toBe(1)

    // sheet بالای پشته است و رویداد را مصرف می‌کند؛ nav اجرا نمی‌شود
    a.pressBack()
    expect(calls).toEqual(['sheet'])
    expect(a.exitApp).not.toHaveBeenCalled()

    unsubSheet()
    // فقط nav مانده که مصرف نمی‌کند ⇒ اجرا می‌شود و بعد خروج
    a.pressBack()
    expect(calls).toEqual(['sheet', 'nav'])
    expect(a.exitApp).toHaveBeenCalledTimes(1)
  })

  it('releases the native backButton listener when the last consumer unsubscribes', async () => {
    const a = fakeApp()
    const lc = createCapacitorLifecycle({ app: a.app, network: fakeNetwork().network })
    await flush()
    expect(a.backListeners.size).toBe(0)

    const unsub = lc.onBack(() => true)
    await flush()
    expect(a.backListeners.size).toBe(1)
    unsub()
    await flush()
    expect(a.backListeners.size).toBe(0)
  })

  it('maps appStateChange isActive to onForeground / onBackground', async () => {
    const a = fakeApp()
    const lc = createCapacitorLifecycle({ app: a.app, network: fakeNetwork().network })
    const fg = vi.fn()
    const bg = vi.fn()
    lc.onForeground(fg)
    lc.onBackground(bg)
    await flush()

    a.emitState(false)
    a.emitState(true)
    expect(fg).toHaveBeenCalledTimes(1)
    expect(bg).toHaveBeenCalledTimes(1)
  })

  it('tracks connectivity synchronously from getStatus and networkStatusChange', async () => {
    const n = fakeNetwork(true)
    const lc = createCapacitorLifecycle({ app: fakeApp().app, network: n.network, initialOnline: false })
    // قبل از جواب getStatus مقدار اولیه برگردانده می‌شود
    expect(lc.isOnline()).toBe(false)
    await flush()
    expect(lc.isOnline()).toBe(true)

    const onOnline = vi.fn()
    const onOffline = vi.fn()
    const u1 = lc.onOnline(onOnline)
    const u2 = lc.onOffline(onOffline)
    await flush()

    n.setStatus(false)
    expect(lc.isOnline()).toBe(false)
    expect(onOffline).toHaveBeenCalledTimes(1)
    n.setStatus(true)
    expect(onOnline).toHaveBeenCalledTimes(1)
    // وضعیت تکراری بدون تغییر، رویداد نمی‌سازد
    n.setStatus(true)
    expect(onOnline).toHaveBeenCalledTimes(1)

    u1()
    u2()
    await flush()
    expect(n.listeners.size).toBe(0)
  })

  it('shares one native network listener across all online/offline subscribers', async () => {
    const n = fakeNetwork(true)
    const lc = createCapacitorLifecycle({ app: fakeApp().app, network: n.network })
    lc.onOnline(() => {})
    lc.onOffline(() => {})
    lc.onOnline(() => {})
    await flush()
    // فقط یک addListener برای هر سه اشتراک ( بعد از flush اول getStatus صدا نشده، فقط addListener )
    expect(n.addListenerCalls).toBe(1)
  })
})
