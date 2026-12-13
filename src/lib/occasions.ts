// ─── مناسبت‌ها: روز بعدی، شمارش سال و فهرست نمایش ──────────────────────────────
// هر مناسبت date دارد ( روز اصلی ). روز نمایش از date و today حساب می‌شود، نه
// ذخیره؛ رکورد با گذشت روز تغییر نمی‌کند و در همگام‌سازی تعارضی تولید نمی‌کند.

import { addYears, compareISO, dateFromISO, type ISODate } from './jalali'
import type { Occasion } from './types'

export interface OccasionView {
  occasion: Occasion
  /** روزی که مناسبت در آن دیده می‌شود */
  date: ISODate
  /** چندمین سال از تاریخ اصلی؛ ۰ برای همان سال اول */
  years: number
  /** چند روز تا آن روز؛ منفی برای روزهای گذشته */
  daysUntil: number
}

/** سقف جست‌وجو؛ تاریخ‌های قدیمی‌تر از این هم جواب می‌دهند ولی بی‌فایده‌اند */
const MAX_YEARS = 200

/**
 * نزدیک‌ترین رویداد مناسبت که امروز یا بعد از آن است.
 * مناسبت یک‌بار مصرف که گذشته → undefined.
 * همیشه از تاریخ اصلی حساب می‌شود: ۳۰ اسفندِ سال کبیسه در سال‌های بعدی به ۲۹ گیر نمی‌کند.
 */
export function nextOccasionDate(o: Pick<Occasion, 'date' | 'repeatYear'>, today: ISODate): ISODate | undefined {
  for (let i = 0; i < MAX_YEARS; i++) {
    const d = i === 0 ? o.date : addYears(o.date, i)
    if (compareISO(d, today) >= 0) return d
    if (!o.repeatYear) return undefined
  }
  return undefined
}

/** فهرست مناسبت‌ها از نزدیک‌ترین به دورترین؛ مناسبت یک‌بار مصرفِ گذشته نمی‌آید */
export function occasionList(occasions: readonly Occasion[], today: ISODate): OccasionView[] {
  const out: OccasionView[] = []
  for (const o of occasions) {
    if (o.deleted) continue
    const date = nextOccasionDate(o, today)
    if (!date) continue
    out.push({
      occasion: o,
      date,
      years: Number(date.slice(0, 4)) - Number(o.date.slice(0, 4)),
      daysUntil: Math.round((dateFromISO(date).getTime() - dateFromISO(today).getTime()) / 86_400_000),
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}