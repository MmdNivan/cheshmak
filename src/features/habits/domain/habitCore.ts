// ─── توابع مرکزی عادت‌ها: هدف، بازه، شمارش ─────────────────────────────────────

import { compareISO, dateFromISO, todayISO, weekdayOf } from '../../../core/jalali'
import type { ISODate } from '../../../core/jalali'
import type { Habit, HabitEvents } from './types'

/** آیا این عادت « چند بار در روز » است؟ */
export function isPerDay(habit: Habit): boolean {
  return (habit.perDay ?? 0) > 0
}

/**
 * آیا روز d داخل برنامه‌ی هفتگی عادت است؟
 * بدون weekdays انتخاب‌شده هر روز روزِ عادت است؛ در غیر این صورت فقط روزهای انتخابی.
 */
export function isScheduled(habit: Pick<Habit, 'weekdays'>, day: ISODate): boolean {
  const days = habit.weekdays ?? []
  return days.length === 0 || days.includes(weekdayOf(dateFromISO(day)))
}

/** هدف روزانه: برای عادت چند بار در روز همان perDay، وگرنه ۱ */
export function dailyTarget(habit: Habit): number {
  return isPerDay(habit) ? Math.max(1, habit.perDay!) : 1
}

/** امروز ( نه گذشته‌ی امروز ) داخل بازه‌ی عادت است؟ */
export function inRange(habit: Habit, day: ISODate = todayISO()): boolean {
  if (habit.startDate && compareISO(day, habit.startDate) < 0) return false
  if (habit.endDate && compareISO(day, habit.endDate) > 0) return false
  return true
}

/** آیا عادت به پایانش رسیده و دیگر فعال نیست؟ */
export function isFinished(habit: Habit, day: ISODate = todayISO()): boolean {
  return Boolean(habit.endDate) && compareISO(day, habit.endDate!) > 0
}

/** روزهای کل بازه؛ برای عادت بدون پایان، از شروع تا امروز */
export function totalDays(habit: Habit, day: ISODate = todayISO()): number {
  if (!habit.startDate) return 0
  const end = habit.endDate ?? day
  return diff(end, habit.startDate) + 1
}

/** چند روز از بازه گذشته ( روز شروع = روز ۱ ) */
export function elapsedDays(habit: Habit, day: ISODate = todayISO()): number {
  if (!habit.startDate) return 0
  if (compareISO(day, habit.startDate) < 0) return 0
  const end = habit.endDate && compareISO(habit.endDate, day) < 0 ? habit.endDate : day
  return diff(end, habit.startDate) + 1
}

/** چند روز تا پایان مانده؛ null یعنی دائمی */
export function daysLeft(habit: Habit, day: ISODate = todayISO()): number | null {
  if (!habit.endDate) return null
  const left = diff(habit.endDate, day)
  return left >= 0 ? left : 0
}

function diff(a: ISODate, b: ISODate): number {
  return Math.round((dateFrom(a).getTime() - dateFrom(b).getTime()) / 86_400_000)
}

function dateFrom(s: ISODate): Date {
  return new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
}

/** شمارش یک روز از رویدادها: +1 ها منهای 1- ها */
export function eventCount(events: HabitEvents[string] | undefined): number {
  if (!events?.length) return 0
  return events.reduce((n, e) => n + e.delta, 0)
}

/** شمارش امروز برای هر دو نوع عادت ( تیک = رویدادِ ضمنی ۱ ) */
export function todayCount(
  habit: Habit,
  checks: Record<string, number> | undefined,
  events: HabitEvents | undefined,
  day: ISODate,
): number {
  if (isPerDay(habit)) return eventCount(events?.[day])
  return (checks?.[day] ?? 0) > 0 ? 1 : 0
}

/** آیا روز d هدف را کامل کرده؟ ( مبنای زنجیره و پیشرفت ) */
export function dayComplete(habit: Habit, checks: Record<string, number> | undefined, events: HabitEvents | undefined, day: ISODate): boolean {
  return todayCount(habit, checks, events, day) >= dailyTarget(habit)
}

/** آیا هنوز می‌توان امروز چیزی ثبت کرد؟ ( روز خارج از برنامه و عادت تمام‌شده خیر ) */
export function canLogToday(habit: Habit, day: ISODate = todayISO()): boolean {
  if (!inRange(habit, day) || habit.archived || habit.deleted) return false
  return isScheduled(habit, day)
}

/**
 * سقف ضربه‌های یک روز: برای عادت چندباره همان هدف روزانه، برای عادت عادی ۱.
 * عادتی که امروز به سقف رسیده، ضربه‌ی بیشتری نمی‌گیرد.
 */
export function canLogMore(habit: Habit, checks: Record<string, number> | undefined, events: HabitEvents | undefined, day: ISODate): boolean {
  if (!canLogToday(habit, day)) return false
  return todayCount(habit, checks, events, day) < dailyTarget(habit)
}

/** شمارش کل از شروع عادت تا d */
export function totalCount(checks: Record<string, number> | undefined, events: HabitEvents | undefined, habit: Habit, day: ISODate): number {
  let n = 0
  if (isPerDay(habit)) {
    for (const [d, list] of Object.entries(events ?? {})) if (d <= day) n += eventCount(list)
  } else {
    for (const [d, at] of Object.entries(checks ?? {})) if (d <= day && at > 0) n++
  }
  return n
}

/**
 * افزودن یک ضربه به رویدادهای روز ( خالص؛ رندر و ذخیره با reducer ).
 * ضربه‌ی مثبت وقتی روز به هدف رسیده باشد نادیده گرفته می‌شود؛ منفی هم از صفر پایین نمی‌رود.
 */
export function addEvent(existing: HabitEvents[string] | undefined, at: number, delta: 1 | -1, cap = Number.POSITIVE_INFINITY): HabitEvents[string] {
  const count = existing && existing.length ? eventCount(existing) : 0
  if ((delta > 0 && count >= cap) || (delta < 0 && count <= 0)) return existing ?? []
  return [...(existing ?? []), { at, delta }]
}
