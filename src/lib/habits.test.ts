import { describe, expect, it } from 'vitest'
import { bestStreak, currentStreak, weekCount, weeklyTarget } from './habits'
import { dayComplete, dailyTarget, daysLeft, elapsedDays, isPerDay, isScheduled, todayCount, totalDays } from './habitCore'
import { addDays, startOfWeek } from './jalali'
import type { Habit, HabitChecks, HabitEvents } from './types'

// امروز = شنبه ۲۸ آذر ۱۴۰۵ ( اول هفته )
const today = '1405-09-28'

const daily: Habit = { id: 'h', name: 'x', color: '#000', targetPerWeek: 7, archived: false, createdAt: 0, updatedAt: 0, deleted: false }
const thrice: Habit = { ...daily, targetPerWeek: 3 }
const water: Habit = { ...daily, perDay: 8 }
const challenge: Habit = { ...daily, startDate: '1405-09-21', endDate: '1405-10-20' } // ۳۰ روزه
// یک‌سه‌پنج‌شنبه ( شنبه=0 → دوشنبه=2، چهارشنبه=4 ) یعنی روزهای ۲، ۴ و ۶ هفته
const monWedFri: Habit = { ...daily, targetPerWeek: 3, weekdays: [2, 4, 6] }

const checksOf = (...days: string[]): HabitChecks => Object.fromEntries(days.map((d) => [d, 1]))
/** رویدادهای ساده: n ضربه در یک روز، یک ثانیه فاصله */
const eventsOf = (n: number): HabitEvents[string] =>
  Array.from({ length: n }, (_, i) => ({ at: 1000 + i * 1000, delta: 1 as const }))
const eventsMap = (day: string, n: number): HabitEvents => ({ [day]: eventsOf(n) })

describe('habitCore', () => {
  it('detects per-day habits and their daily target', () => {
    expect(isPerDay(water)).toBe(true)
    expect(dailyTarget(water)).toBe(8)
    expect(isPerDay(daily)).toBe(false)
    expect(dailyTarget(daily)).toBe(1)
  })

  it('counts a day from events, including undo strokes', () => {
    expect(todayCount(water, undefined, eventsMap(today, 3), today)).toBe(3)
    // ۵ ضربه و ۲ تا برداشته: ۳ می‌ماند
    const ev: HabitEvents[string] = [...eventsOf(5), { at: 99_000, delta: -1 }, { at: 99_500, delta: -1 }]
    expect(todayCount(water, undefined, { [today]: ev }, today)).toBe(3)
    expect(todayCount(water, undefined, {}, today)).toBe(0)
  })

  it('a per-day day is complete only at the daily target', () => {
    expect(dayComplete(water, undefined, eventsMap(today, 7), today)).toBe(false)
    expect(dayComplete(water, undefined, eventsMap(today, 8), today)).toBe(true)
    expect(dayComplete(water, undefined, eventsMap(today, 10), today)).toBe(true)
  })

  it('a simple habit is complete with one check', () => {
    expect(dayComplete(daily, checksOf(today), undefined, today)).toBe(true)
    expect(dayComplete(daily, undefined, undefined, today)).toBe(false)
  })

  it('range helpers for a 30-day challenge', () => {
    // روز دهم چالش
    const d = '1405-09-30'
    expect(elapsedDays(challenge, d)).toBe(10)
    expect(totalDays(challenge, d)).toBe(30)
    expect(daysLeft(challenge, d)).toBe(20)
    expect(daysLeft(daily, d)).toBeNull() // دائمی
  })

  it('elapsed does not run past the end date', () => {
    const after = '1405-11-05'
    expect(elapsedDays(challenge, after)).toBe(30)
    expect(daysLeft(challenge, after)).toBe(0)
  })

  it('without a start date there is no range stat', () => {
    expect(elapsedDays(daily, today)).toBe(0)
    expect(totalDays(daily, today)).toBe(0)
  })
})

describe('weekCount', () => {
  it('counts complete days only, Saturday to Friday', () => {
    const c = checksOf('1405-09-27', today, '1405-09-30', '1405-10-02') // ۲۷ جمعه‌ی هفته‌ی قبل است
    expect(weekCount(c, undefined, daily, startOfWeek(today))).toBe(3)
    expect(weekCount(c, undefined, daily, addDays(startOfWeek(today), 7))).toBe(0)
  })

  it('counts a per-day day only when the target is met', () => {
    const ev = eventsMap(today, 8)
    const evPartial = eventsMap(today, 5)
    expect(weekCount(undefined, ev, water, startOfWeek(today))).toBe(1)
    expect(weekCount(undefined, evPartial, water, startOfWeek(today))).toBe(0)
  })

  it('only counts scheduled days of a weekday habit', () => {
    // weekdayOf: شنبه=0 … جمعه=6. عادتِ [2,4,6]:
    // 1405-09-30 دوشنبه ( 2 )، 1405-10-01 سه‌شنبه ( 3 )، 1405-10-02 چهارشنبه ( 4 )، 1405-10-04 پنجشنبه ( 6 )
    expect(isScheduled(monWedFri, today)).toBe(false) // شنبه
    expect(isScheduled(monWedFri, '1405-09-30')).toBe(true) // دوشنبه
    expect(isScheduled(monWedFri, '1405-10-01')).toBe(false) // سه‌شنبه
    expect(isScheduled(monWedFri, '1405-10-02')).toBe(true) // چهارشنبه
    expect(isScheduled(monWedFri, '1405-10-04')).toBe(true) // پنجشنبه ( 6 )
    // دوشنبه و پنجشنبه‌ی برنامه هر دو می‌شمارند؛ جمعه نمی‌شد اصلا
    const c = checksOf('1405-09-30', '1405-10-04')
    expect(weekCount(c, undefined, monWedFri, startOfWeek(today))).toBe(2)
    // هدف هفتگی = تعداد روزهای انتخابی
    expect(weeklyTarget(monWedFri)).toBe(3)
  })
})

describe('currentStreak', () => {
  it('daily habit: consecutive days ending today', () => {
    expect(currentStreak(checksOf('1405-09-24', '1405-09-25', '1405-09-26', '1405-09-27', today), undefined, daily, today)).toBe(5)
  })

  it('daily habit: still counts when today is not checked yet', () => {
    expect(currentStreak(checksOf('1405-09-26', '1405-09-27'), undefined, daily, today)).toBe(2)
  })

  it('daily habit: breaks on a missed day', () => {
    expect(currentStreak(checksOf('1405-09-24', '1405-09-25', '1405-09-27', today), undefined, daily, today)).toBe(2)
  })

  it('weekly-target habit: consecutive weeks that met the target', () => {
    const c = checksOf('1405-09-20', '1405-09-22', '1405-09-24', '1405-09-26', '1405-09-21', '1405-09-23')
    // هفته‌ی قبل ( ۲۱ تا ۲۷ ) کامل؛ دو هفته قبل فقط ۲ روز → زنجیره ۱
    expect(currentStreak(c, undefined, thrice, today)).toBe(1)
  })

  it('weekly-target habit: zero when the last full week missed', () => {
    expect(currentStreak(checksOf('1405-09-22', '1405-09-24'), undefined, thrice, today)).toBe(0)
  })

  it('per-day habit: streak counts fully-completed days', () => {
    // دیروز ۸/۸، امروز ۳/۸ → زنجیره ۱ ( از دیروز )
    expect(currentStreak(undefined, { ...eventsMap('1405-09-27', 8), ...eventsMap(today, 3) }, water, today)).toBe(1)
    // دیروز ۸/۸ و امروز ۸/۸ → زنجیره ۲
    expect(currentStreak(undefined, { ...eventsMap('1405-09-27', 8), ...eventsMap(today, 8) }, water, today)).toBe(2)
  })

  it('weekday habit: an off day today does not break the streak', () => {
    // طبق weekdayOf: ۲۱ آذر شنبه ( 0 )، ۲۳ دوشنبه ( 2 )، ۲۵ چهارشنبه ( 4 )، ۲۷ جمعه ( 6 ).
    // عادتِ [2,4,6] = دوشنبه/چهارشنبه/جمعه. زنجیره هفته‌محور است:
    // هفته‌ی قبل کامل → زنجیره ۱؛ هفته‌ی قبل ناقص → ۰
    const full = checksOf('1405-09-23', '1405-09-25', '1405-09-27')
    expect(currentStreak(full, undefined, monWedFri, today)).toBe(1)
    expect(currentStreak(checksOf('1405-09-25'), undefined, monWedFri, today)).toBe(0)
  })
})

describe('bestStreak', () => {
  it('finds the longest run even if it ended', () => {
    const c = checksOf('1405-09-01', '1405-09-02', '1405-09-03', '1405-09-10', '1405-09-11', today)
    expect(bestStreak(c, undefined, daily, today)).toBe(3)
  })

  it('works for per-day habits too', () => {
    const ev: HabitEvents = { ...eventsMap('1405-09-01', 8), ...eventsMap('1405-09-02', 8), ...eventsMap('1405-09-03', 5), ...eventsMap('1405-09-04', 8) }
    expect(bestStreak(undefined, ev, water, today)).toBe(2)
  })

  it('ignores future days', () => {
    expect(bestStreak(checksOf('1405-09-27', '1405-09-29', '1405-09-30'), undefined, daily, today)).toBe(1)
  })
})
