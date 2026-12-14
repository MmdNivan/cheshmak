import { describe, expect, it, vi } from 'vitest'
import type { LifecyclePort } from '../../core/ports/lifecycle'
import { createTodayStore, msUntilNextMidnight } from './todayStore'

function fakeLifecycle() {
  const fg = new Set<() => void>()
  const on = new Set<() => void>()
  const lifecycle: LifecyclePort = {
    isOnline: () => true,
    onOnline: (h) => { on.add(h); return () => { on.delete(h) } },
    onOffline: () => () => {},
    onForeground: (h) => { fg.add(h); return () => { fg.delete(h) } },
    onBackground: () => () => {},
    onBack: () => () => {},
  }
  return {
    lifecycle,
    triggerForeground: () => fg.forEach((f) => f()),
    triggerOnline: () => on.forEach((f) => f()),
  }
}

describe('createTodayStore', () => {
  it('notifies subscribers only when the calendar date actually changes (midnight, foreground, online)', () => {
    vi.useFakeTimers()
    try {
      const lc = fakeLifecycle()
      vi.setSystemTime(new Date(2026, 11, 13, 23, 59, 0, 0))
      const store = createTodayStore({ lifecycle: lc.lifecycle, pollIntervalMs: 60_000 })
      const stop = store.start()
      let changes = 0
      const unsub = store.subscribe(() => { changes++ })

      expect(store.getToday()).toBe('1405-09-22')
      // همان روز، ۳۰ ثانیه جلوتر: نباید رندر اضافه بسازد
      vi.setSystemTime(new Date(2026, 11, 13, 23, 59, 30, 0))
      expect(store.refresh()).toBe('1405-09-22')
      expect(changes).toBe(0)

      // بازگشت از پس‌زمینه در روز جدید
      vi.setSystemTime(new Date(2026, 11, 14, 0, 0, 5, 0))
      lc.triggerForeground()
      expect(store.getToday()).toBe('1405-09-23')
      expect(changes).toBe(1)

      // آمدن آنلاین در روز بعدی
      vi.setSystemTime(new Date(2026, 11, 15, 9, 0, 0, 0))
      lc.triggerOnline()
      expect(store.getToday()).toBe('1405-09-24')
      expect(changes).toBe(2)

      unsub()
      stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it('schedules exact midnight timer and advances automatically when midnight passes', () => {
    vi.useFakeTimers()
    try {
      const lc = fakeLifecycle()
      const start = new Date(2026, 11, 13, 23, 59, 55, 0)
      vi.setSystemTime(start)
      const store = createTodayStore({ lifecycle: lc.lifecycle, pollIntervalMs: 3_600_000 })
      const stop = store.start()
      let changes = 0
      store.subscribe(() => { changes++ })

      expect(store.getToday()).toBe('1405-09-22')
      // ۵ ثانیه تا نیمه‌شب + ۲۰۰ms حاشیه
      vi.advanceTimersByTime(5300)
      expect(store.getToday()).toBe('1405-09-23')
      expect(changes).toBe(1)

      stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it('computes positive remaining milliseconds until next local midnight', () => {
    const lateNight = new Date(2026, 11, 13, 23, 59, 55, 0)
    expect(msUntilNextMidnight(lateNight)).toBe(5200)
  })
})
