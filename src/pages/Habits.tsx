import { Bell, BellOff, CalendarClock, Minus, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Checkbox } from '../components/Checkbox'
import { DatePick } from '../components/DatePick'
import { dispatch, useAppState } from '../lib/appStore'
import { addDays, dateFromISO, startOfWeek, todayISO } from '../lib/jalali'
import { bestStreak, currentStreak, isChecked, weekCount } from '../lib/habits'
import { dailyTarget, daysLeft, elapsedDays, isPerDay, isFinished, todayCount, totalDays } from '../lib/habitCore'
import { PALETTE, type Habit, type HabitChecks, type HabitEvents } from '../lib/types'

export function HabitsPage() {
  const { habits: allHabits, habitChecks, habitEvents } = useAppState()
  const habits = useMemo(() => allHabits.filter((h) => !h.deleted && !h.archived && !isFinished(h)), [allHabits, habitEvents])
  const [form, setForm] = useState<Partial<Habit> | null>(null)
  const today = todayISO()

  const openNew = () => setForm({ name: '', color: PALETTE[4], targetPerWeek: 7 })

  return (
    <>
      <h1 className="page-title">عادت‌ها</h1>
      <div className="card">
        {habits.length === 0 && <div className="empty">هنوز عادتی نساخته‌ای</div>}
        {habits.map((h) => (
          <HabitRow key={h.id} habit={h} checks={habitChecks[h.id]} events={habitEvents[h.id]} today={today} onEdit={() => setForm({ ...h })} />
        ))}
      </div>
      {form ? (
        <HabitForm initial={form} onClose={() => setForm(null)} />
      ) : (
        <button type="button" className="fab" aria-label="عادت جدید" onClick={openNew}><Plus size={26} /></button>
      )}
    </>
  )
}

/** ساخت یا ویرایش عادت؛ با initial خالی = ساخت */
function HabitForm({ initial, onClose }: { initial: Partial<Habit>; onClose: () => void }) {
  const isNew = !initial.id
  const [name, setName] = useState(initial.name ?? '')
  const [color, setColor] = useState(initial.color ?? PALETTE[4])
  const [target, setTarget] = useState(initial.targetPerWeek ?? 7)
  const [perDay, setPerDay] = useState<number>(initial.perDay ?? 0)
  const [startDate, setStartDate] = useState(initial.startDate ?? '')
  const [endDate, setEndDate] = useState(initial.endDate ?? '')
  const [reminder, setReminder] = useState(initial.reminderTime ?? '')

  const save = () => {
    if (!name.trim()) return
    const fields = {
      name: name.trim(),
      color,
      targetPerWeek: perDay > 0 ? 7 : target,
      perDay: perDay > 0 ? perDay : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      reminderTime: reminder || undefined,
    }
    if (isNew) dispatch({ type: 'addHabit', ...fields })
    else dispatch({ type: 'updateHabit', id: initial.id!, patch: fields })
    onClose()
  }

  return (
    <div className="card quick form" style={{ marginTop: 12 }}>
      <input className="field" placeholder="نام عادت" value={name} autoFocus
        onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
      <div className="swatches">
        {PALETTE.map((c) => (
          <button key={c} type="button" className={`swatch${color === c ? ' on' : ''}`} style={{ background: c }}
            onClick={() => setColor(c)} aria-label={c} />
        ))}
      </div>

      <label style={{ fontSize: 12, color: 'var(--text-2)' }}>
        {perDay > 0 ? `هدف روزانه: ${perDay} بار` : 'هدف هفتگی: چند روز در هفته'}
      </label>
      {perDay > 0 ? (
        <div className="row" style={{ alignItems: 'center' }}>
          <button type="button" className="btn icon" aria-label="کاهش هدف روزانه" onClick={() => setPerDay(Math.max(1, perDay - 1))}><Minus size={16} /></button>
          <span className="counter" aria-live="polite">{perDay}</span>
          <button type="button" className="btn icon" aria-label="افزایش هدف روزانه" onClick={() => setPerDay(Math.min(50, perDay + 1))}><Plus size={16} /></button>
          <button type="button" className="chip" onClick={() => setPerDay(0)}>حذف هدف روزانه</button>
        </div>
      ) : (
        <>
          <input aria-label="هدف هفتگی" type="range" min={1} max={7} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
          <button type="button" className="chip" onClick={() => setPerDay(8)}><Plus size={13} /> چند بار در روز</button>
        </>
      )}

      <label style={{ fontSize: 12, color: 'var(--text-2)' }}>بازه ( اختیاری؛ برای چالش‌های محدود )</label>
      <div className="row">
        <label className="mini-label">
          شروع
          <DatePick value={startDate || todayISO()} onChange={setStartDate} />
        </label>
        <label className="mini-label">
          پایان
          <DatePick value={endDate || addDays(todayISO(), 30)} onChange={setEndDate} />
        </label>
      </div>

      <div className="row" style={{ alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: 'var(--text-2)', whiteSpace: 'nowrap' }}>یادآور روزانه</span>
        {reminder ? (
          <>
            <input className="field" aria-label="ساعت یادآور" type="time" value={reminder} onChange={(e) => setReminder(e.target.value)} />
            <button type="button" className="btn icon" aria-label="حذف یادآور" onClick={() => setReminder('')}><BellOff size={17} /></button>
          </>
        ) : (
          <button type="button" className="chip" onClick={() => setReminder('20:00')}><Bell size={13} /> افزودن ساعت</button>
        )}
      </div>
      <div className="row">
        <button type="button" className="btn" onClick={onClose}>انصراف</button>
        <button type="button" className="btn primary" disabled={!name.trim()} onClick={save}>{isNew ? 'ساخت' : 'ذخیره'}</button>
      </div>
    </div>
  )
}

function HabitRow({ habit, checks, events, today, onEdit }: {
  habit: Habit
  checks: HabitChecks | undefined
  events: HabitEvents | undefined
  today: string
  onEdit: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const perDay = isPerDay(habit)
  const target = dailyTarget(habit)
  const count = todayCount(habit, checks, events, today)
  const done = isChecked(checks, today)
  const week = weekCount(checks, events, habit, startOfWeek(today))
  const streak = currentStreak(checks, events, habit, today)
  const best = bestStreak(checks, events, habit, today)
  const total = totalDays(habit, today)
  const elapsed = elapsedDays(habit, today)
  const left = daysLeft(habit, today)
  // چند روز تا شروع؛ 0 یعنی شروع شده
  const startsIn = habit.startDate && habit.startDate > today
    ? Math.round((dateFromISO(habit.startDate).getTime() - dateFromISO(today).getTime()) / 86_400_000)
    : 0
  const notStarted = startsIn > 0

  const log = (delta: 1 | -1) => dispatch({ type: 'logHabit', id: habit.id, day: today, delta })

  return (
    <div className={`habit${isFinished(habit, today) ? ' finished' : ''}`}>
      {perDay ? (
        <div className="habit-counter" role="group" aria-label={`ثبت ${habit.name}`}>
          <button type="button" className="check count-btn" aria-label="کاهش" disabled={notStarted || count === 0} onClick={() => log(-1)}><Minus size={14} strokeWidth={2.6} /></button>
          <span className="counter" aria-live="polite">{count}/{target}</span>
          <button type="button" className="check count-btn" aria-label="افزودن" disabled={notStarted} onClick={() => log(1)}><Plus size={14} strokeWidth={2.6} /></button>
        </div>
      ) : (
        <Checkbox checked={done} label={done ? 'برداشتن تیک' : 'تیک امروز'}
          onChange={() => dispatch({ type: 'toggleHabit', id: habit.id, day: today })} />
      )}
      <div className="habit-main">
        <button type="button" className="habit-name" onClick={onEdit} aria-label={`ویرایش ${habit.name}`}>{habit.name}</button>
        <div className="bar">
          {Array.from({ length: Math.min(habit.targetPerWeek, 7) }, (_, i) => <i key={i} className={i < week ? 'on' : ''} />)}
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-2)' }}>
          {notStarted ? (
            <>شروع در {startsIn} روز</>
          ) : perDay ? (
            <>امروز {count} از {target} · زنجیره {streak}{best > streak ? ` · رکورد ${best}` : ''}</>
          ) : (
            <>{week} از {habit.targetPerWeek} این هفته · زنجیره {streak}{best > streak ? ` · رکورد ${best}` : ''}</>
          )}
        </div>
        {habit.startDate && !notStarted && (
          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
            <CalendarClock size={12} style={{ verticalAlign: -2 }} /> روز {elapsed} از {total || '∞'}
            {left !== null && ` · ${left} روز مانده`}
          </div>
        )}
      </div>
      <div className="habit-side">
        {habit.reminderTime && (
          <span className="chip" title={`یادآور ${habit.reminderTime}`}>
            <Bell size={13} /> <span dir="ltr">{habit.reminderTime}</span>
          </span>
        )}
        {confirm ? (
          <button type="button" className="btn danger" onClick={() => dispatch({ type: 'deleteHabit', id: habit.id })}>مطمئنی؟</button>
        ) : (
          <button type="button" className="btn icon" aria-label="حذف عادت" onClick={() => setConfirm(true)}><Trash2 size={16} /></button>
        )}
      </div>
    </div>
  )
}
