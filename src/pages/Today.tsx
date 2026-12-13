import { useMemo, useState } from 'react'
import { TaskRow } from '../components/TaskRow'
import { TaskSheet } from '../components/TaskSheet'
import { QuickAdd } from '../components/QuickAdd'
import { OccasionRow, OccasionSheet, QuickOccasion } from '../components/Occasion'
import { dispatch, useAppState } from '../lib/appStore'
import { occasionList } from '../lib/occasions'
import { addDays, todayISO } from '../lib/jalali'
import { formatLong } from '../lib/format'
import type { Task } from '../lib/types'

/** چند مناسبت نزدیک در « امروز » نشان داده می‌شود */
const OCCASIONS_SHOWN = 5

export function TodayPage() {
  const { tasks, lists: allLists, settings, occasions } = useAppState()
  const [openId, setOpenId] = useState<string | null>(null)
  // برگه‌ی ویرایش مناسبت؛ جدا از تسک تا هر دو هم‌زمان باز نشوند
  const [openOccasionId, setOpenOccasionId] = useState<string | null>(null)
  const today = todayISO()
  const showDone = settings.showCompletedToday
  const horizon = addDays(today, 7)

  const { lists, todayList, upcoming } = useMemo(() => {
    const lists = allLists.filter((l) => !l.deleted)
    // موعد امروز یا عقب‌افتاده، به‌علاوه‌ی ۷ روز آینده
    const live = tasks.filter((t) => !t.deleted && t.dueDate && t.dueDate < horizon)
    // ناتمام‌ها اول، سپس تاریخ و ساعت؛ تسک بدون ساعت اول آن روز می‌آید
    const byDue = (a: Task, b: Task) =>
      Number(a.done) - Number(b.done) ||
      (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
      (a.dueTime ?? '').localeCompare(b.dueTime ?? '')
    return {
      lists,
      todayList: live.filter((t) => t.dueDate! <= today).sort(byDue),
      upcoming: live.filter((t) => t.dueDate! > today).sort(byDue),
    }
  }, [tasks, allLists, today, horizon])

  // مناسبت‌های گذشته ( یک‌بار مصرف ) در این فهرست نیستند؛ فقط در تقویم روی روزشان
  const upcomingOccasions = useMemo(
    () => occasionList(occasions, today).filter((v) => !v.past).slice(0, OCCASIONS_SHOWN),
    [occasions, today],
  )
  const visibleToday = showDone ? todayList : todayList.filter((t) => !t.done)
  const open = tasks.find((t) => t.id === openId)
  const openOccasion = occasions.find((o) => o.id === openOccasionId)

  return (
    <>
      <h1 className="page-title">امروز</h1>
      <p style={{ color: 'var(--text-2)', margin: '-6px 0 14px' }}>{formatLong(today)}</p>
      <QuickAdd listId="inbox" defaultDue={today} />
      <div className="card">
        {visibleToday.length === 0 && <div className="empty">چیزی برای امروز نیست</div>}
        {visibleToday.map((t) => <TaskRow key={t.id} task={t} lists={lists} today={today} onOpen={setOpenId} />)}
      </div>
      {todayList.some((t) => t.done) && (
        <button type="button" className="chip" style={{ marginTop: 10 }}
          onClick={() => dispatch({ type: 'setSettings', patch: { showCompletedToday: !showDone } })}>
          {showDone ? 'پنهان کردن تمام‌شده‌ها' : 'نمایش تمام‌شده‌ها'}
        </button>
      )}
      {upcoming.length > 0 && (
        <>
          <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)' }}>۷ روز آینده</h2>
          <div className="card">
            {upcoming.map((t) => <TaskRow key={t.id} task={t} lists={lists} today={today} onOpen={setOpenId} />)}
          </div>
        </>
      )}
      <h2 className="section-title" style={{ fontSize: 16, color: 'var(--text)', marginTop: 18 }}>مناسبت‌ها</h2>
      <QuickOccasion />
      {upcomingOccasions.length > 0 && (
        <div className="card">
          {upcomingOccasions.map((v) => <OccasionRow key={v.occasion.id} view={v} today={today} onEdit={setOpenOccasionId} />)}
        </div>
      )}
      {open && <TaskSheet task={open} onClose={() => setOpenId(null)} />}
      {openOccasion && <OccasionSheet occasion={openOccasion} onClose={() => setOpenOccasionId(null)} />}
    </>
  )
}
