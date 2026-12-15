// ─── جمع‌آوری یادآورهای همه‌ی فیچرها: موعدهای اکنون و پیش‌رو ────────────────────

import { addDays, isoFromDate, localTime } from '../../core/jalali'
import type { ReminderItem } from '../../core/ports/notifications'
import { dailyTarget, isFinished, isScheduled, selectHabitReminders, todayCount } from '../../features/habits/domain'
import { selectTaskReminders } from '../../features/tasks/domain'
import type { AppState } from './types'

/** یادآورهایی که بیشتر از ۱۲ ساعت از موعدشان گذشته هنگام باز شدن اپ مزاحم نمی‌شوند */
export const MAX_LATE_MS = 12 * 60 * 60_000

/** بازه‌ی پیش‌فرض زمان‌بندی یادآورهای پیش‌رو در سیستم‌عامل ( ۷ روز آینده ) */
export const UPCOMING_WINDOW_DAYS = 7

/** سقف تعداد یادآورهای هم‌زمان در سیستم‌عامل برای حفظ حاشیه‌ی امن زیر محدودیت ۵۰۰ آلارم اندروید */
export const MAX_UPCOMING_REMINDERS = 64

/** یادآورهایی که اکنون باید نشان داده شوند، از قدیم به جدید */
export function dueNow(state: AppState, now: Date = new Date()): ReminderItem[] {
  const nowMs = now.getTime()
  const earliest = nowMs - MAX_LATE_MS
  const inWindow = (at: number) => at <= nowMs && at >= earliest
  return [
    ...selectTaskReminders(state, now),
    ...selectHabitReminders(state, now),
  ]
    .filter((item) => inWindow(item.at))
    .sort((a, b) => a.at - b.at)
}

/**
 * یادآورهای پیش‌رو در بازه‌ی مشخص ( پیش‌فرض ۷ روز آینده ) بر مبنای زمان واقعی ( UTC epoch ).
 * مستقل از نمایش شمسی است و بدون دست‌زدن به reducer تسک و عادت کار می‌کند.
 */
export function upcoming(
  state: AppState,
  now: Date = new Date(),
  windowDays = UPCOMING_WINDOW_DAYS,
  maxCount = MAX_UPCOMING_REMINDERS,
): ReminderItem[] {
  if (windowDays <= 0 || maxCount <= 0) return []
  const startMs = now.getTime()
  const endMs = startMs + windowDays * 24 * 60 * 60_000
  const startIso = isoFromDate(now)
  const out: ReminderItem[] = []

  for (const t of state.tasks) {
    if (t.deleted || t.done || !t.dueDate || !t.dueTime) continue
    if (t.dueDate < startIso) continue
    const at = localTime(t.dueDate, t.dueTime).getTime()
    if (at > startMs && at <= endMs) {
      out.push({
        key: `task:${t.id}:${t.dueDate}`,
        title: t.title,
        body: 'موعد این تسک رسیده است',
        at,
      })
    }
  }

  for (let offset = 0; offset < windowDays; offset++) {
    const day = addDays(startIso, offset)
    for (const h of state.habits) {
      if (h.deleted || h.archived || !h.reminderTime) continue
      if (h.startDate && day < h.startDate) continue
      if (h.endDate && day > h.endDate) continue
      if (isFinished(h, day) || !isScheduled(h, day)) continue
      if (offset === 0 && todayCount(h, state.habitChecks[h.id], state.habitEvents[h.id], day) >= dailyTarget(h)) {
        continue
      }
      const at = localTime(day, h.reminderTime).getTime()
      if (at > startMs && at <= endMs) {
        out.push({
          key: `habit:${h.id}:${day}`,
          title: h.name,
          body: 'امروز این عادت را انجام دادی؟',
          at,
        })
      }
    }
  }

  return out
    .sort((a, b) => a.at - b.at || a.key.localeCompare(b.key))
    .slice(0, maxCount)
}
