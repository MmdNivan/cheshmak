import { Bell, BellOff, CalendarClock, Check, Minus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Checkbox } from '../components/Checkbox'
import { DatePick } from '../components/DatePick'
import { dispatch, useAppState } from '../lib/appStore'
import { addDays, dateFromISO, J_WEEKDAYS, J_WEEKDAYS_SHORT, startOfWeek, todayISO } from '../lib/jalali'
import { bestStreak, currentStreak, isChecked, weekCount, weeklyTarget } from '../lib/habits'
import { canLogMore, dailyTarget, daysLeft, elapsedDays, isFinished, isPerDay, isScheduled, todayCount, totalDays } from '../lib/habitCore'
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
  const [target, setTarget] = useState(initial.weekdays?.length ? 0 : initial.targetPerWeek ?? 7)
  const [weekdays, setWeekdays] = useState<number[]>(initial.weekdays ?? [])
  const [perDay, setPerDay] = useState<number>(initial.perDay ?? 0)
  const [startDate, setStartDate] = useState(initial.startDate ?? '')
  const [endDate, setEndDate] = useState(initial.endDate ?? '')
  const [reminder, setReminder] = useState(initial.reminderTime ?? '')

  const toggleDay = (i: number) =>
    setWeekdays((w) => (w.includes(i) ? w.filter((d) => d !== i) : [...w, i].sort((a, b) => a - b)))

  const save = () => {
    if (!name.trim()) return
    const fields = {
      name: name.trim(),
      color,
      // با روزهای انتخابی، هدف هفتگی = تعداد همان روزها
      targetPerWeek: weekdays.length > 0 ? weekdays.length : perDay > 0 ? 7 : target,
      weekdays: weekdays.length > 0 ? weekdays : undefined,
      perDay: perDay > 0 ? perDay : undefined,
      // بی‌پایان: startDate هم پاک می‌شود تا ردیف « روز x از y » نشان داده نشود
      startDate: endDate ? startDate || undefined : undefined,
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

      {perDay === 0 && (
        <>
          <label style={{ fontSize: 12, color: 'var(--text-2)' }}>
            روزهای هفته {weekdays.length > 0 ? `· هدف: ${weekdays.length} روز` : '· خالی = هر روز'}
          </label>
          <div className="seg weekdays">
            {J_WEEKDAYS_SHORT.map((w, i) => (
              <button key={w} type="button" className={weekdays.includes(i) ? 'on' : ''} aria-label={J_WEEKDAYS[i]}
                aria-pressed={weekdays.includes(i)} onClick={() => toggleDay(i)}>{w}</button>
            ))}
          </div>
        </>
      )}

      <label style={{ fontSize: 12, color: 'var(--text-2)' }}>
        {perDay > 0 ? `هدف روزانه: ${perDay} بار` : weekdays.length > 0 ? `هدف هفتگی: ${weekdays.length} روز` : 'هدف هفتگی: چند روز در هفته'}
      </label>
      {perDay > 0 ? (
        <div className="row" style={{ alignItems: 'center' }}>
          <button type="button" className="btn icon" aria-label="کاهش هدف روزانه" onClick={() => setPerDay(Math.max(1, perDay - 1))}><Minus size={16} /></button>
          <span className="counter" aria-live="polite">{perDay}</span>
          <button type="button" className="btn icon" aria-label="افزایش هدف روزانه" onClick={() => setPerDay(Math.min(50, perDay + 1))}><Plus size={16} /></button>
          <button type="button" className="chip" onClick={() => setPerDay(0)}>حذف هدف روزانه</button>
        </div>
      ) : (
        weekdays.length === 0 && (
          <>
            <input aria-label="هدف هفتگی" type="range" min={1} max={7} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
            <button type="button" className="chip" onClick={() => setPerDay(8)}><Plus size={13} /> چند بار در روز</button>
          </>
        )
      )}
      {weekdays.length > 0 && perDay === 0 && (
        <button type="button" className="chip" style={{ alignSelf: 'flex-start' }} onClick={() => setPerDay(8)}><Plus size={13} /> چند بار در روز</button>
      )}

      <label style={{ fontSize: 12, color: 'var(--text-2)' }}>بازه ( اختیاری؛ برای چالش‌های محدود )</label>
      <div className="seg">
        <button type="button" className={!endDate ? 'on' : ''} onClick={() => setEndDate('')}>بی‌پایان</button>
        <button type="button" className={endDate ? 'on' : ''} onClick={() => setEndDate(addDays(startDate || todayISO(), 30))}>تا تاریخ مشخص</button>
      </div>
      <div className="row">
        {endDate ? (
          <>
            <label className="mini-label">
              شروع
              <DatePick value={startDate || todayISO()} onChange={setStartDate} />
            </label>
            <label className="mini-label">
              پایان
              <DatePick value={endDate} onChange={setEndDate} />
            </label>
          </>
        ) : (
          // عادت بی‌پایانِ از همین امروز؛ تاریخ شروع لازم نیست
          <span className="hint" style={{ margin: 0 }}>از امروز، بدون پایان</span>
        )}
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
  const toggle = () => dispatch({ type: 'toggleHabit', id: habit.id, day: today })
  // روزِ خارج از برنامه‌ی هفتگی: تیک و ضربه ندارد
  const offDay = !isScheduled(habit, today)
  // ضربه‌ی بعدی فقط تا هدف روزانه؛ عادت تمام‌شده یا شروع‌نشده هم تیک نمی‌خورد
  const full = !canLogMore(habit, checks, events, today)
  const mainClick = () => {
    if (notStarted || offDay) return
    if (perDay) {
      if (!full) log(1)
    } else if (!isFinished(habit, today)) {
      toggle()
    }
  }

  return (
    <div className={`habit${isFinished(habit, today) ? ' finished' : ''}`}>
      {perDay ? (
        <div className="habit-counter" role="group" aria-label={`ثبت ${habit.name}`}>
          <button type="button" className="check count-btn" aria-label="کاهش" disabled={notStarted || offDay || count === 0} onClick={() => log(-1)}><Minus size={14} strokeWidth={2.6} /></button>
          <span className="counter" aria-live="polite">{count}/{target}</span>
          {/* با رسیدن به هدف، « + » به تیکِ « انجام شد » تبدیل می‌شود */}
          <button type="button" className={`check count-btn${full ? ' done' : ''}`} aria-label={full ? 'امروز کامل شد' : 'افزودن'} disabled={notStarted || offDay || full} onClick={() => log(1)}>
            {full ? <Check size={14} strokeWidth={3} /> : <Plus size={14} strokeWidth={2.6} />}
          </button>
        </div>
      ) : (
        <Checkbox checked={done} label={done ? 'برداشتن تیک' : 'تیک امروز'} onChange={toggle} disabled={notStarted || offDay || isFinished(habit, today)} />
      )}
      <button
        type="button"
        className="habit-main"
        onClick={mainClick}
        disabled={notStarted || offDay || (!perDay && isFinished(habit, today))}
        aria-label={`${habit.name}: ${perDay ? 'ثبت ضربه' : done ? 'برداشتن تیک' : 'تیک امروز'}`}
      >
        <span className="habit-name">{habit.name}</span>
        <div className="bar">
          {Array.from({ length: Math.min(weeklyTarget(habit), 7) }, (_, i) => <i key={i} className={i < week ? 'on' : ''} />)}
        </div>
        <div className="habit-stat">
          {notStarted ? (
            <>شروع در {startsIn} روز</>
          ) : offDay ? (
            <>امروز جزو روزهای این عادت نیست</>
          ) : perDay ? (
            <>امروز {count} از {target} · زنجیره {streak}{best > streak ? ` · رکورد ${best}` : ''}</>
          ) : (
            <>{week} از {weeklyTarget(habit)} این هفته · زنجیره {streak}{best > streak ? ` · رکورد ${best}` : ''}</>
          )}
        </div>
        {habit.weekdays?.length ? (
          <div className="habit-range">هر {habit.weekdays.map((i) => J_WEEKDAYS[i]).join('، ')}</div>
        ) : null}
        {habit.startDate && !notStarted && (
          <div className="habit-range">
            <CalendarClock size={12} style={{ verticalAlign: -2 }} /> روز {elapsed} از {total || '∞'}
            {left !== null && ` · ${left} روز مانده`}
          </div>
        )}
      </button>
      <div className="habit-side">
        <button type="button" className="btn icon edit" aria-label={`ویرایش ${habit.name}`} onClick={onEdit}><Pencil size={15} /></button>
        {habit.reminderTime && (
          <span className="chip" title={`یادآور ${habit.reminderTime}`}>
            <Bell size={13} /> <span dir="ltr">{habit.reminderTime}</span>
          </span>
        )}
        {confirm ? (
          <button type="button" className="btn danger" onClick={() => dispatch({ type: 'deleteHabit', id: habit.id })}>مطمئنی؟</button>
        ) : (
          <button type="button" className="btn icon delete" aria-label="حذف عادت" onClick={() => setConfirm(true)}><Trash2 size={16} /></button>
        )}
      </div>
    </div>
  )
}
