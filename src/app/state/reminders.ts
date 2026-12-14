// ─── جمع‌آوری یادآورهای همه‌ی فیچرها و محاسبه‌ی موعدهای اکنون ─────────────────

import type { ReminderItem } from '../../core/ports/notifications'
import { selectHabitReminders } from '../../features/habits/domain'
import { selectTaskReminders } from '../../features/tasks/domain'
import type { AppState } from './types'

/** یادآورهایی که بیشتر از ۱۲ ساعت از موعدشان گذشته هنگام باز شدن اپ مزاحم نمی‌شوند */
export const MAX_LATE_MS = 12 * 60 * 60_000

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
