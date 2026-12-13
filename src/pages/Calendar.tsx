import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { TaskRow } from '../components/TaskRow'
import { TaskSheet } from '../components/TaskSheet'
import { useAppState } from '../lib/appStore'
import { addDays, addMonths, dateFromISO, diffDays, J_WEEKDAYS, monthLength, parseISO, startOfWeek, todayISO, weekdayOf, type ISODate } from '../lib/jalali'
import { formatMonth } from '../lib/format'

/** خانه‌های تقویم از شنبه؛ تعداد ردیف‌ها بسته به ماه ۵ یا ۶ است */
function monthCells(anchor: ISODate): { date: ISODate; inMonth: boolean }[] {
  const first = `${anchor.slice(0, 7)}-01`
  const last = addDays(first, monthLength(parseISO(first).jy, parseISO(first).jm) - 1)
  const start = startOfWeek(first)
  // روزهای شب تا جمعه‌ی آخر: همیشه مضربی از ۷
  const days = Math.ceil((diffDays(start, last) + 1) / 7) * 7
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i)
    return { date, inMonth: date >= first && date <= last }
  })
}

export function CalendarPage() {
  const { tasks, lists: allLists } = useAppState()
  const lists = useMemo(() => allLists.filter((l) => !l.deleted), [allLists])
  const today = todayISO()
  const [anchor, setAnchor] = useState<ISODate>(today)
  const [selected, setSelected] = useState<ISODate>(today)
  const [openId, setOpenId] = useState<string | null>(null)
  const cells = useMemo(() => monthCells(anchor), [anchor])
  const dayTasks = useMemo(
    () => tasks.filter((t) => !t.deleted && t.dueDate === selected).sort((a, b) => Number(a.done) - Number(b.done)),
    [tasks, selected],
  )
  const open = tasks.find((t) => t.id === openId)
  // چند تسک ناتمام هر روز دارد؛ برای نقطه‌ی زیر عدد
  const dueByDay = useMemo(() => {
    const map = new Map<ISODate, number>()
    for (const t of tasks) {
      if (t.deleted || t.done || !t.dueDate) continue
      map.set(t.dueDate, (map.get(t.dueDate) ?? 0) + 1)
    }
    return map
  }, [tasks])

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
              {dueByDay.has(date) && <span className="dots"><i /></span>}
            </button>
          ))}
        </div>
      </div>
      <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)' }}>
        {J_WEEKDAYS[weekdayOf(dateFromISO(selected))]} {parseISO(selected).jd} {formatMonth(selected)}
      </h2>
      <div className="card">
        {dayTasks.length === 0 && <div className="empty">تسکی برای این روز نیست</div>}
        {dayTasks.map((t) => <TaskRow key={t.id} task={t} lists={lists} today={today} onOpen={setOpenId} />)}
      </div>
      {open && <TaskSheet task={open} onClose={() => setOpenId(null)} />}
    </>
  )
}
