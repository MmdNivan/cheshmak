import { CalendarClock, Check, Minus, Plus } from 'lucide-react'
import { appRuntime } from '../../../app/bootstrap'
import { Checkbox } from '../../../shared/ui/Checkbox'
import { canLogMore, dailyTarget, isPerDay, todayCount } from '../domain/habitCore'
import type { Habit, HabitChecks, HabitEvents } from '../domain/types'

/** سطر سبک عادت در صفحه‌ی « امروز »: تیک یا شمارنده + نام؛ بدون ویرایش و آمار کامل */
export function TodayHabitRow({ habit, checks, events, today }: {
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

  const log = (delta: 1 | -1) => appRuntime.dispatch({ type: 'logHabit', id: habit.id, day: today, delta })
  const toggle = () => appRuntime.dispatch({ type: 'toggleHabit', id: habit.id, day: today })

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
