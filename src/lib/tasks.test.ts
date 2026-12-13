import { describe, expect, it } from 'vitest'
import { nextOccurrence } from './tasks'
import type { Recurrence } from './types'

// مبنای تقویمی: ۲۲ آذر ۱۴۰۵ = یکشنبه ۱۳ دسامبر ۲۰۲۶
const due = '1405-09-22'

describe('nextOccurrence', () => {
  it('daily', () => {
    const r: Recurrence = { unit: 'day', interval: 1 }
    expect(nextOccurrence(r, due, due)).toBe('1405-09-23')
    expect(nextOccurrence(r, due, '1405-09-30')).toBe('1405-10-01')
  })

  it('every 3 days stays on the grid', () => {
    const r: Recurrence = { unit: 'day', interval: 3 }
    expect(nextOccurrence(r, due, due)).toBe('1405-09-25')
    expect(nextOccurrence(r, due, '1405-09-26')).toBe('1405-09-28')
    expect(nextOccurrence(r, due, '1405-09-27')).toBe('1405-09-28')
  })

  it('weekly crosses into next month', () => {
    const r: Recurrence = { unit: 'week', interval: 1 }
    expect(nextOccurrence(r, due, due)).toBe('1405-09-29')
    expect(nextOccurrence(r, due, '1405-09-29')).toBe('1405-10-06')
  })

  it('monthly keeps the day of month', () => {
    const r: Recurrence = { unit: 'month', interval: 1 }
    expect(nextOccurrence(r, due, due)).toBe('1405-10-22')
    expect(nextOccurrence(r, due, '1405-10-22')).toBe('1405-11-22')
  })

  it('monthly on the 31st clamps, then returns to the 31st', () => {
    const r: Recurrence = { unit: 'month', interval: 1 }
    const base = '1405-06-31' // ۳۱ شهریور
    expect(nextOccurrence(r, base, base)).toBe('1405-07-30') // مهر ۳۰ روز دارد
    expect(nextOccurrence(r, base, '1405-07-30')).toBe('1405-08-30')
    expect(nextOccurrence(r, base, '1405-11-30')).toBe('1405-12-29') // اسفند ۱۴۰۵
    expect(nextOccurrence(r, base, '1405-12-29')).toBe('1406-01-31') // دوباره ۳۱
  })

  it('every 2 months lands on even steps', () => {
    const r: Recurrence = { unit: 'month', interval: 2 }
    // مبنای آذر: آذر، آبان، دی، … شمرده می‌شوند
    expect(nextOccurrence(r, due, '1405-10-22')).toBe('1405-11-22')
    expect(nextOccurrence(r, due, '1405-11-22')).toBe('1406-01-22')
    // مهر روی شبکه نیست؛ از وسط ماه هم به شبکه برمی‌گردد
    expect(nextOccurrence(r, due, '1405-10-30')).toBe('1405-11-22')
  })

  it('yearly clamps leap Esfand 30 to 29', () => {
    const r: Recurrence = { unit: 'year', interval: 1 }
    const base = '1403-12-30' // ۱۴۰۳ کبیسه است
    expect(nextOccurrence(r, base, base)).toBe('1404-12-29')
    expect(nextOccurrence(r, base, '1404-12-29')).toBe('1405-12-29')
  })

  it('respects the until date', () => {
    const r: Recurrence = { unit: 'day', interval: 1, until: '1405-09-24' }
    expect(nextOccurrence(r, due, due)).toBe('1405-09-23')
    expect(nextOccurrence(r, due, '1405-09-24')).toBeUndefined()
  })

  it('returns the base itself when asked about an earlier day', () => {
    const day: Recurrence = { unit: 'day', interval: 1 }
    expect(nextOccurrence(day, due, '1405-09-20')).toBe(due)
    const month: Recurrence = { unit: 'month', interval: 1 }
    expect(nextOccurrence(month, '1405-06-31', '1405-06-30')).toBe('1405-06-31')
  })

  it('weekday pattern picks the next chosen day', () => {
    // شنبه و دوشنبه
    const r: Recurrence = { unit: 'week', interval: 1, weekdays: [0, 2] }
    expect(nextOccurrence(r, due, due)).toBe('1405-09-23') // دوشنبه
    expect(nextOccurrence(r, due, '1405-09-23')).toBe('1405-09-28') // شنبه
    expect(nextOccurrence(r, due, '1405-09-28')).toBe('1405-09-30') // دوشنبه
  })

  it('biweekly weekday pattern skips whole weeks', () => {
    const r: Recurrence = { unit: 'week', interval: 2, weekdays: [0, 2] }
    // هفته‌ی بعدی رد می‌شود
    expect(nextOccurrence(r, due, '1405-09-23')).toBe('1405-10-05') // شنبه
    expect(nextOccurrence(r, due, '1405-10-05')).toBe('1405-10-07') // دوشنبه‌ی همان هفته
    expect(nextOccurrence(r, due, '1405-10-07')).toBe('1405-10-19') // دو هفته بعد
  })
})
