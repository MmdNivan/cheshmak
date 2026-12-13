import { useMemo, useState } from 'react'
import { CalendarClock, Check, Minus, Plus } from 'lucide-react'
import { TaskRow } from '../components/TaskRow'
import { TaskSheet } from '../components/TaskSheet'
import { QuickAdd } from '../components/QuickAdd'
import { Checkbox } from '../components/Checkbox'
import { OccasionRow, OccasionSheet } from '../components/Occasion'
import { dispatch, useAppState } from '../lib/appStore'
import { occasionList } from '../lib/occasions'
import { addDays, compareISO, todayISO } from '../lib/jalali'
import { canLogMore, dailyTarget, isPerDay, isScheduled, todayCount } from '../lib/habitCore'
import { formatLong } from '../lib/format'
import type { Habit, HabitChecks, HabitEvents } from '../lib/types'
import type { Task } from '../lib/types'

/** چند مناسبت نزدیک در « امروز » نشان داده می‌شود */
const OCCASIONS_SHOWN = 5
/** مناسبت‌های تا این چند روز آینده در « امروز » می‌آیند؛ بقیه در تب خودشان */
const OCCASIONS_WINDOW_DAYS = 30

export function TodayPage() {
  const { tasks, lists: allLists, settings, occasions, habits, habitChecks, habitEvents } = useAppState()
  const [openId, setOpenId] = useState<string | null>(null)
  // برگه‌ی ویرایش مناسبت؛ جدا از تسک تا هر دو هم‌زمان باز نشوند
  const [openOccasionId, setOpenOccasionId] = useState<string | null>(null)
  const today = todayISO()
  const showDone = settings.showCompletedToday
  const horizon = addDays(today, 7)
  const occasionHorizon = addDays(today, OCCASIONS_WINDOW_DAYS)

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

  // فقط عادت‌های برنامه‌ی همین امروز؛ فهرست مدیریتی در تب عادت‌هاست
  const todayHabits = useMemo(
    () => habits.filter((h) => !h.deleted && !h.archived && !isFinishedHabit(h, today) && isScheduled(h, today)),
    [habits, today],
  )

  // مناسبت‌های تا یک ماه؛ گذشته‌های یک‌بار مصرف اینجا نمی‌آیند ( در تب خودشان‌اند )
  const upcomingOccasions = useMemo(
    () => occasionList(occasions, today).filter((v) => !v.past && v.date <= occasionHorizon).slice(0, OCCASIONS_SHOWN),
    [occasions, today, occasionHorizon],
  )
  const visibleToday = showDone ? todayList : todayList.filter((t) => !t.done)
  const open = tasks.find((t) => t.id === openId)
  const openOccasion = occasions.find((o) => o.id === openOccasionId)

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
          onClick={() => dispatch({ type: 'setSettings', patch: { showCompletedToday: !showDone } })}>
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
        مناسبت‌ها {upcomingOccasions.length > 0 && <span style={{ fontSize: 12, color: 'var(--text-2)' }}>· تا یک ماه آینده</span>}
      </h2>
      {upcomingOccasions.length > 0 && (
        <div className="card">
          {upcomingOccasions.map((v) => <OccasionRow key={v.occasion.id} view={v} today={today} onEdit={setOpenOccasionId} />)}
        </div>
      )}
      {upcomingOccasions.length === 0 && (
        <p className="hint" style={{ margin: '0 4px 8px' }}>مناسبتی تا یک ماه آینده نیست؛ همه‌ی مناسبت‌ها در تب « مناسبت‌ها ».</p>
      )}
      {open && <TaskSheet task={open} onClose={() => setOpenId(null)} />}
      {openOccasion && <OccasionSheet occasion={openOccasion} onClose={() => setOpenOccasionId(null)} />}
    </>
  )
}

/** عادتِ تمام‌شده از بازه؛ نسخه‌ی ساده برای فیلتر « امروز » */
function isFinishedHabit(h: Habit, today: string): boolean {
  return Boolean(h.endDate) && compareISO(today, h.endDate!) > 0
}

/** سطر سبک عادت در « امروز »: تیک یا شمارنده + نام؛ بدون ویرایش و آمار کامل */
function TodayHabitRow({ habit, checks, events, today }: {
  habit: Habit
  checks: HabitChecks | undefined
  events: HabitEvents | undefined
  today: string
}) {
  const perDay = isPerDay(habit)
  const target = dailyTarget(habit)
  const count = todayCount(habit, checks, events, today)
  const done = count >= target
  const full = !canLogMore(habit, checks, events, today)

  const log = (delta: 1 | -1) => dispatch({ type: 'logHabit', id: habit.id, day: today, delta })
  const toggle = () => dispatch({ type: 'toggleHabit', id: habit.id, day: today })

  return (
    <div className="habit today-habit">
      {perDay ? (
        <div className="habit-counter" role="group" aria-label={`ثبت ${habit.name}`}>
          <button type="button" className="check count-btn" aria-label="کاهش" disabled={count === 0} onClick={() => log(-1)}><Minus size={14} strokeWidth={2.6} /></button>
          <span className="counter" aria-live="polite">{count}/{target}</span>
          <button type="button" className={`check count-btn${full ? ' done' : ''}`} aria-label={full ? 'امروز کامل شد' : 'افزودن'} disabled={full} onClick={() => log(1)}>
            {full ? <Check size={14} strokeWidth={3} /> : <Plus size={14} strokeWidth={2.6} />}
          </button>
        </div>
      ) : (
        <Checkbox checked={count > 0} label={done ? 'برداشتن تیک' : 'تیک امروز'} onChange={toggle} />
      )}
      <div className="today-habit-main">
        <span className="habit-name">{habit.name}</span>
        <span className="today-habit-when">
          {perDay
            ? <>{done ? 'کامل شد' : `امروز ${count} از ${target}`}</>
            : done ? 'انجام شد' : 'هنوز امروز'}
        </span>
      </div>
      {habit.reminderTime && (
        <span className="chip" title={`یادآور ${habit.reminderTime}`}>
          <CalendarClock size={12} /> <span dir="ltr">{habit.reminderTime}</span>
        </span>
      )}
    </div>
  )
}
