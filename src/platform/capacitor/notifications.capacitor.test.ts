import { describe, expect, it, vi } from 'vitest'
import { createUnsupportedNotifications } from './notifications.capacitor'

describe('createUnsupportedNotifications', () => {
  it('reports unsupported from every method, so no UI can promise notifications', async () => {
    const n = createUnsupportedNotifications()
    expect(n.canNotify()).toBe(false)
    expect(n.supportsScheduling()).toBe(false)
    expect(await n.permission()).toBe('unsupported')
    expect(await n.requestPermission()).toBe('unsupported')
  })

  it('never touches the browser Notification global', async () => {
    // اگر این آداپتور به Notification جهانی دست بزند، روی WebView اندروید وضعیت دروغین می‌سازد
    const spy = vi.fn()
    vi.stubGlobal('Notification', spy)
    try {
      const n = createUnsupportedNotifications()
      n.show({ key: 'k', title: 't', body: 'b', at: 0 })
      await n.schedule({ key: 'k', title: 't', body: 'b', at: 0, id: 1 })
      await n.cancel(1)
      await n.requestPermission()
      expect(spy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('is a safe no-op: show/schedule/cancel resolve and nothing is pending', async () => {
    const n = createUnsupportedNotifications()
    expect(() => n.show({ key: 'k', title: 't', body: 'b', at: 0 })).not.toThrow()
    await expect(n.schedule({ key: 'k', title: 't', body: 'b', at: 0, id: 1 })).resolves.toBeUndefined()
    await expect(n.cancel(1)).resolves.toBeUndefined()
    await expect(n.getPendingIds?.()).resolves.toEqual([])
  })
})
