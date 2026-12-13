// ─── قالب‌بندی نمایشی ─────────────────────────────────────────────────────────

import { dateFromISO, J_MONTHS, J_WEEKDAYS, parseISO, weekdayOf, type ISODate } from './jalali'

/** « ۲۲ آذر » یا « ۲۲ آذر ۱۴۰۵ » */
export function formatDate(iso: ISODate, withYear = false): string {
  const j = parseISO(iso)
  return `${j.jd} ${J_MONTHS[j.jm - 1]}${withYear ? ` ${j.jy}` : ''}`
}

/** « امروز »، « فردا »، « دیروز » یا تاریخ؛ سال فقط وقتی فرق دارد نشان داده می‌شود */
export function formatRelative(iso: ISODate, today: ISODate): string {
  const diff = Math.round((dateFromISO(iso).getTime() - dateFromISO(today).getTime()) / 86_400_000)
  if (diff === 0) return 'امروز'
  if (diff === 1) return 'فردا'
  if (diff === -1) return 'دیروز'
  return formatDate(iso, iso.slice(0, 4) !== today.slice(0, 4))
}

/** « یکشنبه ۲۲ آذر » */
export function formatLong(iso: ISODate): string {
  return `${J_WEEKDAYS[weekdayOf(dateFromISO(iso))]} ${formatDate(iso)}`
}

/** « آذر ۱۴۰۵ » برای سربرگ تقویم */
export function formatMonth(iso: ISODate): string {
  const j = parseISO(iso)
  return `${J_MONTHS[j.jm - 1]} ${j.jy}`
}
