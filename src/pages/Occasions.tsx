import { useMemo, useState } from 'react'
import { OccasionRow, OccasionSheet, QuickOccasion } from '../components/Occasion'
import { useAppState } from '../lib/appStore'
import { occasionList } from '../lib/occasions'
import { J_MONTHS, parseISO, todayISO } from '../lib/jalali'

/** تب مناسبت‌ها: فرم کامل + همه‌ی مناسبت‌ها، گروه‌بندی‌شده بر اساس ماه */
export function OccasionsPage() {
  const { occasions } = useAppState()
  const today = todayISO()
  const [openId, setOpenId] = useState<string | null>(null)

  const views = useMemo(() => occasionList(occasions, today), [occasions, today])
  const open = occasions.find((o) => o.id === openId)

  // گروه‌بندی بر اساس ماهِ روز نمایش؛ داخل هر ماه بر اساس روز
  const groups = useMemo(() => {
    const map = new Map<number, typeof views>()
    for (const v of views) {
      const m = parseISO(v.date).jm
      if (!map.has(m)) map.set(m, [])
      map.get(m)!.push(v)
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0])
  }, [views])

  return (
    <>
      <h1 className="page-title">مناسبت‌ها</h1>
      <QuickOccasion />
      {views.length === 0 && (
        <div className="card"><div className="empty">هنوز مناسبتی نساخته‌ای</div></div>
      )}
      {groups.map(([month, items]) => (
        <div key={month}>
          <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)' }}>{J_MONTHS[month - 1]}</h2>
          <div className="card">
            {items.map((v) => <OccasionRow key={v.occasion.id} view={v} today={today} onEdit={setOpenId} />)}
          </div>
        </div>
      ))}
      {open && <OccasionSheet occasion={open} onClose={() => setOpenId(null)} />}
    </>
  )
}
