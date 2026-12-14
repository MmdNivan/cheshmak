// ─── منطق تکرار تسک‌ها ──────────────────────────────────────────────────────────

import { addDays, addMonths, addYears, compareISO, dateFromISO, diffDays, startOfWeek, weekdayOf } from '../../../core/jalali'
import type { ISODate } from '../../../core/jalali'
import type { Recurrence, Task } from './types'

export const PRIORITY_LABEL: Record<number, string> = {
  0: 'بدون اولویت',
  1: 'کم',
  2: 'متوسط',
  3: 'فوری',
}

/** سقف جست‌وجوی روزانه برای الگوی روزهای هفته ( حدود ده سال ) */
const MAX_SCAN_DAYS = 7 * 520

function intervalOf(r: Recurrence): number {
  return Math.max(1, Math.floor(r.interval || 1))
}

/** مبنای تکرار: recBase اگر باشد، وگرنه خود dueDate */
export function recurrenceBase(task: Task): ISODate | undefined {
  return task.recBase ?? task.dueDate
}

/** آیا d یکی از روزهای انتخابی هفته است و هفته‌اش در بازه‌ی تکرار می‌افتد؟ */
function matchesWeekdays(r: Recurrence, base: ISODate, d: ISODate): boolean {
  const days = r.weekdays ?? []
  if (!days.includes(weekdayOf(dateFromISO(d)))) return false
  // هفته‌ها از شنبه‌ی هفته‌ی مبنا شمرده می‌شوند؛ آن هفته صفر است
  const weeks = diffDays(startOfWeek(base), startOfWeek(d)) / 7
  return weeks % intervalOf(r) === 0
}

/** چند ماه کامل از a تا b؛ فقط برای تخمین نقطه‌ی شروع */
function monthsSince(a: ISODate, b: ISODate): number {
  const [ay, am] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  return (by - ay) * 12 + (bm - am)
}

/**
 * اولین دور تکرار بعد از « after »؛ undefined یعنی تکرار تمام شده.
 * همیشه از « base » حساب می‌شود تا ماهانه در روز ۳۱ به روز ۳۰ نچسبد.
 */
export function nextOccurrence(r: Recurrence, base: ISODate, after: ISODate): ISODate | undefined {
  const n = intervalOf(r)
  const ok = (d: ISODate) => !(r.until && compareISO(d, r.until) > 0)
  if (compareISO(after, base) < 0) return ok(base) ? base : undefined

  if (r.unit === 'month' || r.unit === 'year') {
    const monthly = r.unit === 'month'
    const k0 = Math.max(n, Math.floor(monthsSince(base, after) / (monthly ? 1 : 12) / n) * n)
    for (let k = k0; k < k0 + 4 * n; k += n) {
      const d = monthly ? addMonths(base, k) : addYears(base, k)
      if (compareISO(d, after) > 0) return ok(d) ? d : undefined
    }
    return undefined
  }

  if (!r.weekdays?.length) {
    const stepDays = r.unit === 'day' ? n : 7 * n
    const gap = diffDays(base, addDays(after, 1))
    const d = addDays(base, Math.ceil(gap / stepDays) * stepDays)
    return ok(d) ? d : undefined
  }

  let d = addDays(after, 1)
  for (let i = 0; i < MAX_SCAN_DAYS; i++) {
    if (r.until && compareISO(d, r.until) > 0) return undefined
    if (matchesWeekdays(r, base, d)) return d
    d = addDays(d, 1)
  }
  return undefined
}
