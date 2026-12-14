// ─── store واکنش‌گرای تاریخ امروز ( مستقل از React؛ پوشش نیمه‌شب، پس‌زمینه و تغییر ساعت/timezone ) ─

import { isoFromDate, type ISODate } from '../../core/jalali'
import type { LifecyclePort } from '../../core/ports/lifecycle'

export interface ClockSnapshot {
  today: ISODate
  /** اختلاف منطقه‌زمانی به دقیقه ( برای تشخیص تغییر timezone ) */
  tzOffset: number
  /** ساعت UTC گردشده به ساعت؛ تغییر دستی ساعت دستگاه حتی در همان روز را آشکار می‌کند */
  clockHour: number
}

export interface TodayStore {
  getToday(): ISODate
  getSnapshot(): ClockSnapshot
  subscribe(listener: () => void): () => void
  /** بررسی فوری تاریخ و ساعت/منطقه‌زمانی؛ فقط در صورت تغییر واقعی به شنونده‌ها اطلاع می‌دهد */
  refresh(now?: Date): ISODate
  start(): () => void
}

export interface TodayStoreDeps {
  lifecycle: LifecyclePort
  /** تزریق ساعت برای تست قطعی و بدون وابستگی به window/timer واقعی */
  now?: () => Date
  /** فاصله‌ی بررسی سبک برای پوشش خواب دستگاه در نیمه‌شب و تغییر ساعت/timezone */
  pollIntervalMs?: number
}

const DEFAULT_POLL_MS = 30_000
const MIDNIGHT_MARGIN_MS = 200

function readSnapshot(now: Date): ClockSnapshot {
  return {
    today: isoFromDate(now),
    tzOffset: now.getTimezoneOffset(),
    clockHour: Math.floor(now.getTime() / 3_600_000),
  }
}

/** میلی‌ثانیه باقی‌مانده تا نیمه‌شب محلی بعدی ( با حاشیه‌ی امن ۲۰۰ms ) */
export function msUntilNextMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0)
  return Math.max(50, next.getTime() - now.getTime() + MIDNIGHT_MARGIN_MS)
}

export function createTodayStore(deps: TodayStoreDeps): TodayStore {
  const pollIntervalMs = deps.pollIntervalMs ?? DEFAULT_POLL_MS
  const getNow = deps.now ?? (() => new Date())
  let snap = readSnapshot(getNow())
  const listeners = new Set<() => void>()

  function emit(): void {
    for (const l of listeners) l()
  }

  function refresh(now: Date = getNow()): ISODate {
    const next = readSnapshot(now)
    // تغییر منطقه‌زمانی یا تغییر دستی ساعت ( حتی بدون عوض‌شدن تاریخ ) شنونده‌ها را باخبر می‌کند
    // تا یادآورها و نمایش امروز در زمان جدید همگام شوند؛ اگر هیچ‌چیز عوض نشده رندر اضافه نمی‌سازد
    if (
      next.today !== snap.today ||
      next.tzOffset !== snap.tzOffset ||
      Math.abs(next.clockHour - snap.clockHour) > 1
    ) {
      snap = next
      emit()
    } else {
      snap = next
    }
    return snap.today
  }

  return {
    getToday: () => snap.today,
    getSnapshot: () => snap,

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    refresh,

    start() {
      let disposed = false
      let midnightTimer: ReturnType<typeof setTimeout> | undefined

      const scheduleMidnight = () => {
        if (disposed) return
        clearTimeout(midnightTimer)
        midnightTimer = setTimeout(() => {
          if (disposed) return
          refresh()
          scheduleMidnight()
        }, msUntilNextMidnight(getNow()))
      }

      const check = () => {
        if (disposed) return
        refresh()
        scheduleMidnight()
      }

      scheduleMidnight()
      const pollTimer = setInterval(check, pollIntervalMs)
      const unsubFg = deps.lifecycle.onForeground(check)
      const unsubOnline = deps.lifecycle.onOnline(check)

      const hasWindow = typeof window !== 'undefined'
      const hasDoc = typeof document !== 'undefined'
      const onFocus = () => check()
      const onVisibility = () => {
        if (document.visibilityState === 'visible') check()
      }
      if (hasWindow) window.addEventListener('focus', onFocus)
      if (hasDoc) document.addEventListener('visibilitychange', onVisibility)

      return () => {
        disposed = true
        clearTimeout(midnightTimer)
        clearInterval(pollTimer)
        unsubFg()
        unsubOnline()
        if (hasWindow) window.removeEventListener('focus', onFocus)
        if (hasDoc) document.removeEventListener('visibilitychange', onVisibility)
      }
    },
  }
}
