import { J_MONTHS, monthLength, parseISO } from '../lib/jalali'
import type { ISODate } from '../lib/jalali'

/** سه select جدا برای روز/ماه/سال جلالی؛ مقادیر از تاریخ جلالی */
export function DatePick({ value, onChange }: { value: ISODate; onChange: (d: ISODate) => void }) {
  const j = parseISO(value)
  const y = Number(j.jy)
  const m = Number(j.jm)
  const set = (yy: number, mm: number, dd: number) =>
    onChange(`${yy}-${String(mm).padStart(2, '0')}-${String(Math.min(dd, monthLength(yy, mm))).padStart(2, '0')}`)
  return (
    <div className="row">
      <select className="field" aria-label="سال" value={y} onChange={(e) => set(Number(e.target.value), m, j.jd)}>
        {Array.from({ length: 11 }, (_, i) => y - 5 + i).map((yy) => <option key={yy} value={yy}>{yy}</option>)}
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
