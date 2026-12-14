import { useMemo, useState } from 'react'
import { appRuntime } from '../../app/bootstrap'
import { useAppState } from '../../app/state/hooks'
import { formatLong } from '../../core/format'
import { addDays, todayISO } from '../../core/jalali'
import { EventRow, EventSheet, eventList } from '../events'
import { isFinished, isScheduled, TodayHabitRow } from '../habits'
import { QuickAdd, TaskRow, TaskSheet, type Task } from '../tasks'

/** چند رویداد نزدیک در « امروز » نشان داده می‌شود */
const EVENTS_SHOWN = 5
/** رویدادهای تا این چند روز آینده در « امروز » می‌آیند؛ بقیه در تب خودشان */
const EVENTS_WINDOW_DAYS = 30

export function TodayPage() {
  const { tasks, lists: allLists, settings, events, habits, habitChecks, habitEvents } = useAppState()
  const [openId, setOpenId] = useState<string | null>(null)
  const [openEventId, setOpenEventId] = useState<string | null>(null)
  const today = todayISO()
  const showDone = settings.showCompletedToday
  const horizon = addDays(today, 7)
  const eventHorizon = addDays(today, EVENTS_WINDOW_DAYS)

  const { lists, todayList, upcoming } = useMemo(() => {
    const activeLists = allLists.filter((l) => !l.deleted)
    const live = tasks.filter((t) => !t.deleted && t.dueDate && t.dueDate < horizon)
    const byDue = (a: Task, b: Task) =>
      Number(a.done) - Number(b.done) ||
      (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
      (a.dueTime ?? '').localeCompare(b.dueTime ?? '')
    return {
      lists: activeLists,
      todayList: live.filter((t) => t.dueDate! <= today).sort(byDue),
      upcoming: live.filter((t) => t.dueDate! > today).sort(byDue),
    }
  }, [tasks, allLists, today, horizon])

  // فقط عادت‌های برنامه‌ی همین امروز؛ فهرست مدیریتی در تب عادت‌هاست
  const todayHabits = useMemo(
    () => habits.filter((h) => !h.deleted && !h.archived && !isFinished(h, today) && isScheduled(h, today)),
    [habits, today],
  )

  const upcomingEvents = useMemo(
    () => eventList(events, today).filter((v) => !v.past && v.date <= eventHorizon).slice(0, EVENTS_SHOWN),
    [events, today, eventHorizon],
  )

  const visibleToday = showDone ? todayList : todayList.filter((t) => !t.done)
  const open = tasks.find((t) => t.id === openId)
  const openEvent = events.find((e) => e.id === openEventId)

  return (
    <>
      <h1 className="page-title">امروز</h1>
      <p style={{ color: 'var(--text-2)', margin: '-6px 0 14px' }}>{formatLong(today)}</p>
      <QuickAdd defaultDue={today} />
      <div className="card">
        {visibleToday.length === 0 && <div className="empty">چیزی برای امروز نیست</div>}
        {visibleToday.map((t) => <TaskRow key={t.id} task={t} lists={lists} today={today} onOpen={setOpenId} />)}
      </div>
      {todayList.some((t) => t.done) && (
        <button type="button" className="chip" style={{ marginTop: 10 }}
          onClick={() => appRuntime.dispatch({ type: 'setSettings', patch: { showCompletedToday: !showDone } })}>
          {showDone ? 'پنهان کردن تمام‌شده‌ها' : 'نمایش تمام‌شده‌ها'}
        </button>
      )}
      {todayHabits.length > 0 && (
        <>
          <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)' }}>عادت‌های امروز</h2>
          <div className="card">
            {todayHabits.map((h) => (
              <TodayHabitRow key={h.id} habit={h} checks={habitChecks[h.id]} events={habitEvents[h.id]} today={today} />
            ))}
          </div>
        </>
      )}
      {upcoming.length > 0 && (
        <>
          <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)' }}>۷ روز آینده</h2>
          <div className="card">
            {upcoming.map((t) => <TaskRow key={t.id} task={t} lists={lists} today={today} onOpen={setOpenId} />)}
          </div>
        </>
      )}
      <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)', marginTop: 18 }}>
        رویدادها {upcomingEvents.length > 0 && <span style={{ fontSize: 12, color: 'var(--text-2)' }}>· تا یک ماه آینده</span>}
      </h2>
      {upcomingEvents.length > 0 && (
        <div className="card">
          {upcomingEvents.map((v) => <EventRow key={v.event.id} view={v} today={today} onEdit={setOpenEventId} />)}
        </div>
      )}
      {upcomingEvents.length === 0 && (
        <p className="hint" style={{ margin: '0 4px 8px' }}>رویدادی تا یک ماه آینده نیست؛ همه‌ی رویدادها در تب « رویدادها ».</p>
      )}
      {open && <TaskSheet task={open} onClose={() => setOpenId(null)} />}
      {openEvent && <EventSheet event={openEvent} onClose={() => setOpenEventId(null)} />}
    </>
  )
}
