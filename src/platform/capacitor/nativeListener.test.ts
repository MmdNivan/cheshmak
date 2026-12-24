import { describe, expect, it, vi } from 'vitest'
import type { ListenerHandle } from './nativeListener'
import { subscribeNative } from './nativeListener'

/** یک addListener جعلی که resolve شدن آن را می‌توان به‌تعویق انداخت */
function controlledAddListener() {
  let pending: ((h: ListenerHandle) => void) | null = null
  let registered: ((e: { n: number }) => void) | null = null
  const removed = vi.fn(async () => {})
  const addListener = vi.fn((listener: (e: { n: number }) => void) => {
    registered = listener
    return new Promise<ListenerHandle>((resolve) => {
      pending = resolve
    })
  })
  return {
    addListener,
    removed,
    get registered() { return registered },
    /** تکمیل ثبت ( شبیه‌سازی resolve شدن پلاگین بومی ) */
    resolveRegistration() {
      pending?.({ remove: removed })
      pending = null
    },
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('subscribeNative', () => {
  it('delivers events after registration and removes the listener on unsubscribe', async () => {
    const c = controlledAddListener()
    const handler = vi.fn()
    const unsub = subscribeNative(c.addListener, handler)
    c.resolveRegistration()
    await flush()

    c.registered!({ n: 1 })
    expect(handler).toHaveBeenCalledWith({ n: 1 })

    unsub()
    await flush()
    expect(c.removed).toHaveBeenCalledTimes(1)
    // بعد از unsubscribe، رویداد دیگر به handler نمی‌رسد
    c.registered!({ n: 2 })
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('removes a listener whose registration resolves only after unsubscribe (StrictMode race)', async () => {
    const c = controlledAddListener()
    const handler = vi.fn()
    const unsub = subscribeNative(c.addListener, handler)

    // unsubscribe قبل از اینکه addListener resolve شود
    unsub()
    expect(c.removed).not.toHaveBeenCalled()

    c.resolveRegistration()
    await flush()

    // listener دیرتر ثبت شده؛ باید همان لحظه حذف شود و هرگز اجرا نشود
    expect(c.removed).toHaveBeenCalledTimes(1)
    c.registered!({ n: 1 })
    expect(handler).not.toHaveBeenCalled()
  })

  it('never delivers events between unsubscribe and the registration resolving', async () => {
    const c = controlledAddListener()
    const handler = vi.fn()
    const unsub = subscribeNative(c.addListener, handler)
    unsub()
    // رویداد در بازه‌ی بحرانی
    c.registered!({ n: 1 })
    expect(handler).not.toHaveBeenCalled()
  })

  it('treats multiple unsubscribe calls as a single removal', async () => {
    const c = controlledAddListener()
    const unsub = subscribeNative(c.addListener, () => {})
    c.resolveRegistration()
    await flush()
    unsub()
    unsub()
    unsub()
    await flush()
    expect(c.removed).toHaveBeenCalledTimes(1)
  })

  it('reports a failed registration to onError and stays a no-op', async () => {
    const onError = vi.fn()
    const failing = vi.fn(() => Promise.reject(new Error('bridge unavailable')))
    const unsub = subscribeNative<{ n: number }>(failing, () => {}, onError)
    await flush()
    expect(onError).toHaveBeenCalledTimes(1)
    expect(() => unsub()).not.toThrow()
  })
})
