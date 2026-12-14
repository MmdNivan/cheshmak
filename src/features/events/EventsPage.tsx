import { useMemo, useState } from 'react'
import { useAppState, useToday } from '../../app/state/hooks'
import { J_MONTHS, parseISO } from '../../core/jalali'
import { eventList } from './domain/eventLogic'
import { EventRow, EventSheet, QuickEvent } from './components/Event'

/** تب رویدادها ( مناسبت‌ها ): فرم کامل + همه‌ی رویدادها، گروه‌بندی‌شده بر اساس ماه */
export function EventsPage() {
  const { events } = useAppState()
  const today = useToday()
  const [openId, setOpenId] = useState<string | null>(null)

  const views = useMemo(() => eventList(events, today), [events, today])
  const open = events.find((e) => e.id === openId)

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
      <h1 className="page-title">رویدادها</h1>
      <QuickEvent />
      {views.length === 0 && (
        <div className="card"><div className="empty">هنوز رویدادی نساخته‌ای</div></div>
      )}
      {groups.map(([month, items]) => (
        <div key={month}>
          <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)' }}>{J_MONTHS[month - 1]}</h2>
          <div className="card">
            {items.map((v) => <EventRow key={v.event.id} view={v} today={today} onEdit={setOpenId} />)}
          </div>
        </div>
      ))}
      {open && <EventSheet event={open} onClose={() => setOpenId(null)} />}
    </>
  )
}
