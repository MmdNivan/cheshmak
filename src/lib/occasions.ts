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
  /** روز نمایش گذشته است؛ فقط برای مناسبت یک‌بار مصرف پیش می‌آید */
  past: boolean
}

/** سقف جست‌وجو؛ تاریخ‌های قدیمی‌تر از این هم جواب می‌دهند ولی بی‌فایده‌اند */
const MAX_YEARS = 200

/**
 * روزی که مناسبت در آن دیده می‌شود؛ نزدیک‌ترین رویداد از today به بعد.
 * همیشه از تاریخ اصلی حساب می‌شود: ۳۰ اسفندِ سال کبیسه در سال‌های بعدی به ۲۹ گیر نمی‌کند.
 * مناسبت یک‌بار مصرف تاریخ خودش را برمی‌گرداند، حتی گذشته ( occasionList تصمیم می‌گیرد ).
 */
export function nextOccasionDate(o: Pick<Occasion, 'date' | 'repeatYear'>, today: ISODate): ISODate {
  if (!o.repeatYear) return o.date
  for (let i = 0; i < MAX_YEARS; i++) {
    const d = i === 0 ? o.date : addYears(o.date, i)
    if (compareISO(d, today) >= 0) return d
  }
  // تاریخ بیش از ۲۰۰ سال گذشته: آخرین سال جست‌وجو
  return addYears(o.date, MAX_YEARS)
}

/** آیا این روز نمایش، گذشته است؟ */
export function isPastOccasion(o: Pick<Occasion, 'repeatYear'>, date: ISODate, today: ISODate): boolean {
  return !o.repeatYear && compareISO(date, today) < 0
}

/**
 * فهرست مناسبت‌ها از نزدیک‌ترین به دورترین.
 * مناسبت یک‌بار مصرفِ گذشته با برچسب past می‌آید و به آخر لیست می‌رود: کاربر می‌فهمد
 * که تاریخش گذشته و می‌تواند پاکش کند یا درستش کند، ولی بالای فهرست جا نمی‌گیرد.
 */
export function occasionList(occasions: readonly Occasion[], today: ISODate): OccasionView[] {
  const out: OccasionView[] = []
  for (const o of occasions) {
    if (o.deleted) continue
    const date = nextOccasionDate(o, today)
    out.push({
      occasion: o,
      date,
      years: Number(date.slice(0, 4)) - Number(o.date.slice(0, 4)),
      daysUntil: Math.round((dateFromISO(date).getTime() - dateFromISO(today).getTime()) / 86_400_000),
      past: isPastOccasion(o, date, today),
    })
  }
  // گذشته‌ها آخر، سپس بر اساس روز
  return out.sort((a, b) => Number(a.past) - Number(b.past) || a.date.localeCompare(b.date))
}
