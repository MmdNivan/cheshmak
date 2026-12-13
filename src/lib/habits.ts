// ─── آمار عادت‌ها: تیک، زنجیره، آمار ──────────────────────────────────────────

import { addDays, dateFromISO, startOfWeek } from './jalali'
import type { ISODate } from './jalali'
import { dayComplete, isPerDay } from './habitCore'
import type { Habit, HabitChecks, HabitEvents } from './types'

export function isChecked(checks: HabitChecks | undefined, day: ISODate): boolean {
  return (checks?.[day] ?? 0) > 0
}

/** تعداد روزهای کامل‌شده در هفته‌ای که از day شروع می‌شود */
export function weekCount(checks: HabitChecks | undefined, events: HabitEvents | undefined, habit: Habit, week: ISODate): number {
  let n = 0
  for (let i = 0; i < 7; i++) {
    if (dayComplete(habit, checks, events, addDays(week, i))) n++
  }
  return n
}

/** آخرین هفته‌ای که به هدف هفتگی رسیده، از این هفته به عقب */
function weeksOnTarget(checks: HabitChecks, events: HabitEvents | undefined, habit: Habit, today: ISODate): number {
  let week = startOfWeek(today)
  if (weekCount(checks, events, habit, week) < habit.targetPerWeek) week = addDays(week, -7)
  let n = 0
  while (n < 520 && weekCount(checks, events, habit, week) >= habit.targetPerWeek) {
    n++
    week = addDays(week, -7)
  }
  return n
}

/** روزهای پشت‌سرهم کامل تا امروز ( یا دیروز اگر امروز هنوز کامل نشده ) */
function dayStreak(checks: HabitChecks | undefined, events: HabitEvents | undefined, habit: Habit, today: ISODate): number {
  let d = dayComplete(habit, checks, events, today) ? today : addDays(today, -1)
  let n = 0
  while (n < 5000 && dayComplete(habit, checks, events, d)) {
    n++
    d = addDays(d, -1)
  }
  return n
}

/** طولانی‌ترین زنجیره‌ی روزهای کامل تا امروز */
export function bestStreak(checks: HabitChecks | undefined, events: HabitEvents | undefined, habit: Habit, today: ISODate): number {
  const all = new Set([...Object.keys(checks ?? {}), ...Object.keys(events ?? {})])
  const days = [...all].filter((k) => k <= today).sort()
  let best = 0
  let run = 0
  let prev: ISODate | undefined
  for (const d of days) {
    if (!dayComplete(habit, checks, events, d)) {
      run = 0
    } else {
      run = prev && diffDays(prev, d) === 1 ? run + 1 : 1
      best = Math.max(best, run)
    }
    prev = d
  }
  return best
}

function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((dateFromISO(b).getTime() - dateFromISO(a).getTime()) / 86_400_000)
}

/** زنجیره‌ی فعلی: عادت ساده با هدف هفتگی → هفته‌های پیوسته؛ بقیه → روزهای پیوسته */
export function currentStreak(checks: HabitChecks | undefined, events: HabitEvents | undefined, habit: Habit, today: ISODate): number {
  if (!isPerDay(habit) && habit.targetPerWeek < 7) return weeksOnTarget(checks!, events, habit, today)
  return dayStreak(checks, events, habit, today)
}
