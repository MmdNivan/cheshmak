// ─── منطق رویدادها: روز بعدی، شمارش سال و فهرست نمایش ─────────────────────────
// هر رویداد date دارد ( روز اصلی ). روز نمایش از date و today حساب می‌شود، نه
// ذخیره؛ رکورد با گذشت روز تغییر نمی‌کند و در همگام‌سازی تعارضی تولید نمی‌کند.

import { addYears, compareISO, dateFromISO, type ISODate } from '../../../core/jalali'
import type { AppEvent } from './types'

export interface EventView {
  event: AppEvent
  /** روزی که رویداد در آن دیده می‌شود */
  date: ISODate
  /** چندمین سال از تاریخ اصلی؛ ۰ برای همان سال اول */
  years: number
  /** چند روز تا آن روز؛ منفی برای روزهای گذشته */
  daysUntil: number
  /** روز نمایش گذشته است؛ فقط برای رویداد یک‌بار مصرف پیش می‌آید */
  past: boolean
}

/** سقف جست‌وجو؛ تاریخ‌های قدیمی‌تر از این هم جواب می‌دهند ولی بی‌فایده‌اند */
const MAX_YEARS = 200

/**
 * روزی که رویداد در آن دیده می‌شود؛ نزدیک‌ترین رویداد از today به بعد.
 * همیشه از تاریخ اصلی حساب می‌شود: ۳۰ اسفندِ سال کبیسه در سال‌های بعدی به ۲۹ گیر نمی‌کند.
 * رویداد یک‌بار مصرف تاریخ خودش را برمی‌گرداند، حتی گذشته ( eventList تصمیم می‌گیرد ).
 */
export function nextEventDate(e: Pick<AppEvent, 'date' | 'repeatYear'>, today: ISODate): ISODate {
  if (!e.repeatYear) return e.date
  for (let i = 0; i < MAX_YEARS; i++) {
    const d = i === 0 ? e.date : addYears(e.date, i)
    if (compareISO(d, today) >= 0) return d
  }
  // تاریخ بیش از ۲۰۰ سال گذشته: آخرین سال جست‌وجو
  return addYears(e.date, MAX_YEARS)
}

/** آیا این روز نمایش، گذشته است؟ */
export function isPastEvent(e: Pick<AppEvent, 'repeatYear'>, date: ISODate, today: ISODate): boolean {
  return !e.repeatYear && compareISO(date, today) < 0
}

/**
 * فهرست رویدادها از نزدیک‌ترین به دورترین.
 * رویداد یک‌بار مصرفِ گذشته با برچسب past می‌آید و به آخر لیست می‌رود.
 */
export function eventList(events: readonly AppEvent[], today: ISODate): EventView[] {
  const out: EventView[] = []
  for (const e of events) {
    if (e.deleted) continue
    const date = nextEventDate(e, today)
    out.push({
      event: e,
      date,
      years: Number(date.slice(0, 4)) - Number(e.date.slice(0, 4)),
      daysUntil: Math.round((dateFromISO(date).getTime() - dateFromISO(today).getTime()) / 86_400_000),
      past: isPastEvent(e, date, today),
    })
  }
  // گذشته‌ها آخر، سپس بر اساس روز
  return out.sort((a, b) => Number(a.past) - Number(b.past) || a.date.localeCompare(b.date))
}
