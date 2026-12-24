import { describe, expect, it, vi } from 'vitest'
import { createBackStack } from './backStack'

describe('createBackStack', () => {
  it('dispatches Back in LIFO order and falls through when a handler returns false', () => {
    const stack = createBackStack()
    const calls: string[] = []

    const unsubNav = stack.register(() => {
      calls.push('nav')
      return true
    })
    const unsubSheet = stack.register(() => {
      calls.push('sheet')
      return true
    })

    expect(stack.dispatch()).toBe(true)
    expect(calls).toEqual(['sheet'])

    unsubSheet()
    expect(stack.dispatch()).toBe(true)
    expect(calls).toEqual(['sheet', 'nav'])

    // وقتی هیچ handlerای مصرف نکند، false برمی‌گردد تا رفتار پیش‌فرض پلتفرم اجرا شود
    unsubNav()
    expect(stack.size()).toBe(0)
    expect(stack.dispatch()).toBe(false)
  })

  it('continues down the stack when an upper handler returns false or throws', () => {
    const stack = createBackStack()
    const calls: string[] = []

    stack.register(() => {
      calls.push('fallback')
      return true
    })
    stack.register(() => {
      calls.push('passthrough')
      return false
    })
    const unsubBroken = stack.register(() => {
      calls.push('broken')
      throw new Error('boom')
    })

    expect(stack.dispatch()).toBe(true)
    expect(calls).toEqual(['broken', 'passthrough', 'fallback'])
    unsubBroken()
  })

  it('runs only one handler per Back event (the first that consumes it)', () => {
    const stack = createBackStack()
    const lower = vi.fn(() => true)
    const upper = vi.fn(() => true)
    stack.register(lower)
    stack.register(upper)

    expect(stack.dispatch()).toBe(true)
    expect(upper).toHaveBeenCalledTimes(1)
    expect(lower).not.toHaveBeenCalled()
  })

  it('is safe when a handler unsubscribes itself or another handler during dispatch', () => {
    const stack = createBackStack()
    const calls: string[] = []

    stack.register(() => {
      calls.push('a')
      return true
    })
    const unsubB = stack.register(() => {
      calls.push('b')
      // خودش را حذف می‌کند و رویداد را مصرف نمی‌کند تا پایین‌تر ادامه دهد
      unsubB()
      return false
    })
    // C بالای پشته است و B را در حین اجرا حذف می‌کند
    stack.register(() => {
      calls.push('c')
      unsubB()
      return false
    })

    expect(stack.dispatch()).toBe(true)
    // b توسط c حذف شد و اجرا نشد؛ فقط c و بعد a
    expect(calls).toEqual(['c', 'a'])
    // a و c هنوز در پشته‌اند ( b حذف شده )
    expect(stack.size()).toBe(2)
  })

  it('unsubscribing twice or after the handler already ran is a no-op', () => {
    const stack = createBackStack()
    const unsub = stack.register(() => true)
    expect(stack.size()).toBe(1)
    unsub()
    unsub()
    expect(stack.size()).toBe(0)
  })

  it('starts empty and returns false without any handler', () => {
    const stack = createBackStack()
    expect(stack.size()).toBe(0)
    expect(stack.dispatch()).toBe(false)
  })
})
