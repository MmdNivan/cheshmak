// ─── آمار عادت‌ها: تیک، زنجیره، آمار ──────────────────────────────────────────

import { addDays, startOfWeek } from './jalali'
import type { ISODate } from './jalali'
import { dayComplete, isPerDay, isScheduled } from './habitCore'
import type { Habit, HabitChecks, HabitEvents } from './types'

export function isChecked(checks: HabitChecks | undefined, day: ISODate): boolean {
  return (checks?.[day] ?? 0) > 0
}

/** تعداد روزهای کامل‌شده‌ی برنامه‌ریزی‌شده در هفته‌ای که از day شروع می‌شود */
export function weekCount(checks: HabitChecks | undefined, events: HabitEvents | undefined, habit: Habit, week: ISODate): number {
  let n = 0
  for (let i = 0; i < 7; i++) {
    const d = addDays(week, i)
    // روز خارج از برنامه ( مثلا جمعه‌ی عادتِ یک‌سه‌پنج ) در هدف هفتگی نمی‌آید
    if (!isScheduled(habit, d)) continue
    if (dayComplete(habit, checks, events, d)) n++
  }
  return n
}

/** آخرین هفته‌ای که به هدف هفتگی رسیده، از این هفته به عقب */
function weeksOnTarget(checks: HabitChecks, events: HabitEvents | undefined, habit: Habit, today: ISODate): number {
  let week = startOfWeek(today)
  if (weekCount(checks, events, habit, week) < weeklyTarget(habit)) week = addDays(week, -7)
  let n = 0
  while (n < 520 && weekCount(checks, events, habit, week) >= weeklyTarget(habit)) {
    n++
    week = addDays(week, -7)
  }
  return n
}

/** هدف هفتگی مؤثر: با روزهای انتخابی، تعداد همان روزها */
export function weeklyTarget(habit: Pick<Habit, 'weekdays' | 'targetPerWeek'>): number {
  const days = habit.weekdays ?? []
  return days.length > 0 ? days.length : habit.targetPerWeek
}

/** روزهای پشت‌سرهم کامل تا امروز ( یا دیروز اگر امروز هنوز کامل نشده ) */
function dayStreak(checks: HabitChecks | undefined, events: HabitEvents | undefined, habit: Habit, today: ISODate): number {
  // امروزِ خارج از برنامه زنجیره را نمی‌شکند؛ از روز برنامه‌ی قبلی می‌شماریم
  let d = dayComplete(habit, checks, events, today) ? today : prevScheduled(habit, today)
  let n = 0
  while (n < 5000 && dayComplete(habit, checks, events, d)) {
    n++
    d = prevScheduled(habit, d)
  }
  return n
}

/** روز برنامه‌ریزی‌شده‌ی قبلی، قبل از day */
function prevScheduled(habit: Habit, day: ISODate): ISODate {
  let d = addDays(day, -1)
  for (let i = 0; i < 7 && !isScheduled(habit, d); i++) d = addDays(d, -1)
  return d
}
/** طولانی‌ترین زنجیره‌ی روزهای کاملِ برنامه‌ریزی‌شده تا امروز */
export function bestStreak(checks: HabitChecks | undefined, events: HabitEvents | undefined, habit: Habit, today: ISODate): number {
  const all = new Set([...Object.keys(checks ?? {}), ...Object.keys(events ?? {})])
  const days = [...all].filter((k) => k <= today && isScheduled(habit, k)).sort()
  let best = 0
  let run = 0
  let prev: ISODate | undefined
  for (const d of days) {
    if (!dayComplete(habit, checks, events, d)) {
      run = 0
    } else {
      // « پشت‌سرهم » یعنی بدون رد کردن یک روزِ برنامه‌ریزی‌شده
      run = prev && prevScheduled(habit, d) === prev ? run + 1 : 1
      best = Math.max(best, run)
    }
    prev = d
  }
  return best
}

/** زنجیره‌ی فعلی: عادت ساده با هدف هفتگی → هفته‌های پیوسته؛ بقیه → روزهای پیوسته */
export function currentStreak(checks: HabitChecks | undefined, events: HabitEvents | undefined, habit: Habit, today: ISODate): number {
  // روزهای انتخابی هم هدف هفتگی دارند و با هفته سنجیده می‌شوند
  if (!isPerDay(habit) && weeklyTarget(habit) < 7) return weeksOnTarget(checks!, events, habit, today)
  return dayStreak(checks, events, habit, today)
}
