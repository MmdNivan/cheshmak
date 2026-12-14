import { describe, expect, it } from 'vitest'
import { createBackStack } from './lifecycle.web'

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
})
