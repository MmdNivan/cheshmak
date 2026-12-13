import { J_MONTHS, monthLength, parseISO } from '../lib/jalali'
import type { ISODate } from '../lib/jalali'

interface Props {
  value: ISODate
  onChange: (d: ISODate) => void
  /**
   * سال‌های قابل انتخاب. پیش‌فرض: پنج سال قبل و بعدِ سالِ مقدار فعلی.
   * برای مناسبت‌ها بازه‌ی کامل داده می‌شود تا تاریخ تولد هم انتخاب‌شدنی باشد.
   */
  years?: number[]
}

/** سال‌های پیش‌فرض: پنج سال قبل و بعدِ y */
function around(y: number): number[] {
  return Array.from({ length: 11 }, (_, i) => y - 5 + i)
}

/** سه select جدا برای روز/ماه/سال جلالی؛ مقادیر از تاریخ جلالی */
export function DatePick({ value, onChange, years }: Props) {
  const j = parseISO(value)
  const y = Number(j.jy)
  const m = Number(j.jm)
  const set = (yy: number, mm: number, dd: number) =>
    onChange(`${yy}-${String(mm).padStart(2, '0')}-${String(Math.min(dd, monthLength(yy, mm))).padStart(2, '0')}`)
  const list = years ?? around(y)
  return (
    <div className="row">
      <select className="field" aria-label="سال" value={y} onChange={(e) => set(Number(e.target.value), m, j.jd)}>
        {/* سالِ مقدار فعلی همیشه در فهرست باشد، حتی اگر بیرون بازه است */}
        {!list.includes(y) && <option value={y}>{y}</option>}
        {list.map((yy) => <option key={yy} value={yy}>{yy}</option>)}
      </select>
      <select className="field" aria-label="ماه" value={m} onChange={(e) => set(y, Number(e.target.value), j.jd)}>
        {J_MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
      </select>
      <select className="field" aria-label="روز" value={j.jd} onChange={(e) => set(y, m, Number(e.target.value))}>
        {Array.from({ length: monthLength(y, m) }, (_, i) => i + 1).map((dd) => <option key={dd} value={dd}>{dd}</option>)}
      </select>
    </div>
  )
}
