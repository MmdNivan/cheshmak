// ─── تاریخ جلالی بدون کتابخانه‌ی خارجی ───────────────────────────────────────
// تبدیل میلادی → جلالی با Intl.DateTimeFormat خود runtime انجام می‌شود.
// تبدیل جلالی → میلادی با جست‌وجوی روز در همان مبدأ انجام می‌شود، پس یک منبع
// حقیقت داریم و داده‌ی جدولی جداگانه لازم نیست.

export interface JDate {
  jy: number
  /** 1..12 */
  jm: number
  /** 1..31 */
  jd: number
}

/** 'YYYY-MM-DD' جلالی */
export type ISODate = string

const J_FORMAT = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
})

export const J_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
] as const

export const J_WEEKDAYS = [
  'شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه',
] as const

/** یک‌حرفی برای چیپ‌های انتخاب روز */
export const J_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const

/** شنبه = 0 … جمعه = 6 */
export function weekdayOf(d: Date): number {
  return (d.getDay() + 1) % 7
}

export function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function toJalali(d: Date): JDate {
  const parts = J_FORMAT.formatToParts(d)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return { jy: get('year'), jm: get('month'), jd: get('day') }
}

export function isoOf(j: JDate): ISODate {
  return `${j.jy}-${pad(j.jm)}-${pad(j.jd)}`
}

export function parseISO(s: ISODate): JDate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) throw new Error(`bad date: ${s}`)
  return { jy: Number(m[1]), jm: Number(m[2]), jd: Number(m[3]) }
}

/** میلادی محلی → 'YYYY-MM-DD' جلالی */
export function isoFromDate(d: Date): ISODate {
  return isoOf(toJalali(d))
}

/**
 * جلالی → میلادی ( نیمه‌شب محلی ).
 * از نزدیک‌ترین حدس شروع می‌کند و روزبه‌روز جلو/عقب می‌رود تا دقیقاً همان روز جلالی پیدا شود.
 */
export function dateFromISO(s: ISODate): Date {
  const j = parseISO(s)
  // 1 فروردین ≈ 21 مارس
  const guess = new Date(j.jy + 621, 2, j.jd + 19 + daysBeforeMonth(j.jm))
  guess.setHours(0, 0, 0, 0)
  let d = guess
  for (let i = 0; i < 40; i++) {
    const cur = toJalali(d)
    const cmp = compare(cur, j)
    if (cmp === 0) return d
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (cmp < 0 ? 1 : -1))
  }
  throw new Error(`jalali → gregorian failed for ${s}`)
}

function daysBeforeMonth(jm: number): number {
  return jm <= 7 ? (jm - 1) * 31 : 186 + (jm - 7) * 30
}

export function compare(a: JDate, b: JDate): number {
  return a.jy - b.jy || a.jm - b.jm || a.jd - b.jd
}

export function compareISO(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** ساعت « HH:MM » روی یک تاریخ جلالی → زمان محلی */
export function localTime(iso: ISODate, hhmm: string): Date {
  const d = dateFromISO(iso)
  const [h, m] = hhmm.split(':').map(Number)
  d.setHours(h || 0, m || 0, 0, 0)
  return d
}

/** جابه‌جایی n روز ( می‌تواند منفی باشد ) روی تاریخ جلالی */
export function addDays(s: ISODate, n: number): ISODate {
  const d = dateFromISO(s)
  return isoFromDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
}

/** اختلاف روز بین دو تاریخ جلالی: b − a */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((dateFromISO(b).getTime() - dateFromISO(a).getTime()) / 86_400_000)
}

export function isLeap(jy: number): boolean {
  // اسفند سال کبیسه ۳۰ روز دارد
  return parseISO(addDays(`${jy}-12-29`, 1)).jm === 12
}

export function monthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31
  if (jm <= 11) return 30
  return isLeap(jy) ? 30 : 29
}

/** کد ISO امروز به وقت محلی */
export function todayISO(): ISODate {
  return isoFromDate(new Date())
}

/** شنبه‌ی همان هفته */
export function startOfWeek(s: ISODate): ISODate {
  return addDays(s, -weekdayOf(dateFromISO(s)))
}

/** آخر هفته‌ی شمسی = جمعه */
export function endOfWeek(s: ISODate): ISODate {
  return addDays(startOfWeek(s), 6)
}

/** روز یکم همان ماه */
export function startOfMonth(s: ISODate): ISODate {
  const j = parseISO(s)
  return isoOf({ jy: j.jy, jm: j.jm, jd: 1 })
}

/** آخرین روز همان ماه */
export function endOfMonth(s: ISODate): ISODate {
  const j = parseISO(s)
  return isoOf({ jy: j.jy, jm: j.jm, jd: monthLength(j.jy, j.jm) })
}

/** جابه‌جایی ماه با گیره‌کردن روز به طول ماه مقصد */
export function addMonths(s: ISODate, n: number): ISODate {
  const j = parseISO(s)
  const total = j.jy * 12 + (j.jm - 1) + n
  const jy = Math.floor(total / 12)
  const jm = (total % 12) + 1
  return isoOf({ jy, jm, jd: Math.min(j.jd, monthLength(jy, jm)) })
}

/** جابه‌جایی سال؛ ۳۰ اسفند سال کبیسه به ۲۹ اسفند گیره می‌شود */
export function addYears(s: ISODate, n: number): ISODate {
  const j = parseISO(s)
  const jy = j.jy + n
  return isoOf({ jy, jm: j.jm, jd: Math.min(j.jd, monthLength(jy, j.jm)) })
}
