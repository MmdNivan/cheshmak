import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useAppState, useToday } from '../../app/state/hooks'
import { formatMonth } from '../../core/format'
import { addDays, addMonths, dateFromISO, diffDays, J_WEEKDAYS, monthLength, parseISO, startOfWeek, weekdayOf, type ISODate } from '../../core/jalali'
import { EventRow, EventSheet, eventList } from '../events'
import { TaskRow, TaskSheet } from '../tasks'

/** خانه‌های تقویم از شنبه؛ تعداد ردیف‌ها بسته به ماه ۵ یا ۶ است */
function monthCells(anchor: ISODate): { date: ISODate; inMonth: boolean }[] {
  const first = `${anchor.slice(0, 7)}-01`
  const last = addDays(first, monthLength(parseISO(first).jy, parseISO(first).jm) - 1)
  const start = startOfWeek(first)
  const days = Math.ceil((diffDays(start, last) + 1) / 7) * 7
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i)
    return { date, inMonth: date >= first && date <= last }
  })
}

export function CalendarPage() {
  const { tasks, lists: allLists, events } = useAppState()
  const lists = useMemo(() => allLists.filter((l) => !l.deleted), [allLists])
  const today = useToday()
  const [anchor, setAnchor] = useState<ISODate>(today)
  const [selected, setSelected] = useState<ISODate>(today)
  const [openId, setOpenId] = useState<string | null>(null)
  const [openEventId, setOpenEventId] = useState<string | null>(null)
  const cells = useMemo(() => monthCells(anchor), [anchor])
  const dayTasks = useMemo(
    () => tasks.filter((t) => !t.deleted && t.dueDate === selected).sort((a, b) => Number(a.done) - Number(b.done)),
    [tasks, selected],
  )
  const open = tasks.find((t) => t.id === openId)
  const openEvent = events.find((e) => e.id === openEventId)

  const dueByDay = useMemo(() => {
    const map = new Map<ISODate, number>()
    for (const t of tasks) {
      if (t.deleted || t.done || !t.dueDate) continue
      map.set(t.dueDate, (map.get(t.dueDate) ?? 0) + 1)
    }
    return map
  }, [tasks])

  const eventViews = useMemo(() => eventList(events, today).filter((v) => !v.past), [events, today])
  const pastEvents = useMemo(() => eventList(events, today).filter((v) => v.past), [events, today])
  const eventDays = useMemo(() => new Set(eventViews.map((v) => v.date)), [eventViews])
  const pastEventDays = useMemo(() => new Set(pastEvents.map((v) => v.date)), [pastEvents])
  const dayEvents = useMemo(
    () => [...eventViews, ...pastEvents].filter((v) => v.date === selected),
    [eventViews, pastEvents, selected],
  )

  return (
    <>
      <div className="cal-head">
        <button type="button" className="btn icon" aria-label="ماه قبل" onClick={() => setAnchor(addMonths(anchor, -1))}><ChevronRight size={20} /></button>
        <b>{formatMonth(anchor)}</b>
        <button type="button" className="btn icon" aria-label="ماه بعد" onClick={() => setAnchor(addMonths(anchor, 1))}><ChevronLeft size={20} /></button>
      </div>
      <div className="card" style={{ padding: 8 }}>
        <div className="cal-grid">
          {J_WEEKDAYS.map((w) => <div key={w} className="dow">{w[0]}</div>)}
          {cells.map(({ date, inMonth }) => (
            <button
              key={date}
              type="button"
              className={`cal-day${date === today ? ' today' : ''}${inMonth ? '' : ' other'}`}
              onClick={() => setSelected(date)}
              style={date === selected ? { outline: '2px solid var(--accent)', outlineOffset: -2 } : undefined}
            >
              {parseISO(date).jd}
              {(dueByDay.has(date) || eventDays.has(date) || pastEventDays.has(date)) && (
                <span className="dots">
                  {dueByDay.has(date) && <i />}
                  {eventDays.has(date) && <i className="occ" />}
                  {pastEventDays.has(date) && <i className="occ past" />}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)' }}>
        {J_WEEKDAYS[weekdayOf(dateFromISO(selected))]} {parseISO(selected).jd} {formatMonth(selected)}
      </h2>
      {dayEvents.length > 0 && (
        <div className="card" style={{ marginBottom: 10 }}>
          {dayEvents.map((v) => <EventRow key={v.event.id} view={v} today={today} onEdit={setOpenEventId} />)}
        </div>
      )}
      {(dayTasks.length > 0 || dayEvents.length === 0) && (
        <div className="card">
          {dayTasks.length === 0 && <div className="empty">تسکی برای این روز نیست</div>}
          {dayTasks.map((t) => <TaskRow key={t.id} task={t} lists={lists} today={today} onOpen={setOpenId} />)}
        </div>
      )}
      {open && <TaskSheet task={open} onClose={() => setOpenId(null)} />}
      {openEvent && <EventSheet event={openEvent} onClose={() => setOpenEventId(null)} />}
    </>
  )
}
