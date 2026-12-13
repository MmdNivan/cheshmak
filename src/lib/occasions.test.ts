import { describe, expect, it } from 'vitest'
import { isPastOccasion, nextOccasionDate, occasionList } from './occasions'
import type { Occasion } from './types'

// امروز = یکشنبه ۲۲ آذر ۱۴۰۵
const today = '1405-09-22'

function occasion(p: Partial<Occasion> = {}): Occasion {
  return { id: 'o', title: 'تولد', date: '1385-06-31', repeatYear: true, createdAt: 0, updatedAt: 0, deleted: false, ...p }
}

describe('nextOccasionDate', () => {
  it('shows a yearly occasion on its next coming year', () => {
    // ۳۱ شهریور ۱۴۰۵ گذشته است؛ سال بعدش می‌آید
    expect(nextOccasionDate(occasion({ date: '1385-06-31' }), today)).toBe('1406-06-31')
  })

  it('stays on the same day when today is the day, then moves a year', () => {
    expect(nextOccasionDate(occasion({ date: '1405-09-22' }), today)).toBe('1405-09-22')
    expect(nextOccasionDate(occasion({ date: '1405-09-22' }), '1405-09-23')).toBe('1406-09-22')
  })

  it('a non-repeating occasion always shows its own date, past or not', () => {
    expect(nextOccasionDate(occasion({ date: '1405-09-20', repeatYear: false }), today)).toBe('1405-09-20')
    expect(nextOccasionDate(occasion({ date: '1405-09-22', repeatYear: false }), today)).toBe(today)
    expect(nextOccasionDate(occasion({ date: '1405-10-01', repeatYear: false }), today)).toBe('1405-10-01')
  })

  it('returns to the 30th of Esfand after the leap year, not stuck on the 29th', () => {
    // ۱۴۰۳ و ۱۴۰۸ کبیسه‌اند؛ محاسبه از تاریخ اصلی است، نه زنجیره‌ای
    expect(nextOccasionDate(occasion({ date: '1403-12-30' }), '1404-01-01')).toBe('1404-12-29')
    expect(nextOccasionDate(occasion({ date: '1403-12-30' }), '1408-01-01')).toBe('1408-12-30')
  })

  it('gives up 200 years ahead for a very old date', () => {
    expect(nextOccasionDate(occasion({ date: '1000-01-01' }), today)).toBe('1200-01-01')
  })
})

describe('isPastOccasion', () => {
  it('flags a non-repeating occasion whose day is before today', () => {
    expect(isPastOccasion({ repeatYear: false }, '1405-09-20', today)).toBe(true)
    expect(isPastOccasion({ repeatYear: false }, today, today)).toBe(false)
    expect(isPastOccasion({ repeatYear: false }, '1405-10-01', today)).toBe(false)
    // روز نمایشِ تکرارشونده همیشه امروز یا بعد است
    expect(isPastOccasion({ repeatYear: true }, '1406-06-31', today)).toBe(false)
  })
})

describe('occasionList', () => {
  it('sorts by coming date and measures years and days', () => {
    const list = occasionList(
      [occasion({ id: 'b', date: '1385-06-31' }), occasion({ id: 'a', date: '1405-09-25', repeatYear: false })],
      today,
    )
    expect(list.map((v) => v.occasion.id)).toEqual(['a', 'b'])
    expect(list[0]).toMatchObject({ date: '1405-09-25', years: 0, daysUntil: 3, past: false })
    expect(list[1]).toMatchObject({ date: '1406-06-31', years: 21, daysUntil: 283, past: false })
  })

  it('keeps a past one-time occasion, flagged, at the end of the list', () => {
    const list = occasionList(
      [occasion({ id: 'old', date: '1405-01-01', repeatYear: false }), occasion({ id: 'soon', date: '1405-09-25', repeatYear: false })],
      today,
    )
    expect(list.map((v) => v.occasion.id)).toEqual(['soon', 'old'])
    expect(list[1]).toMatchObject({ date: '1405-01-01', daysUntil: -267, past: true })
    expect(list[0].past).toBe(false)
  })

  it('drops deleted occasions', () => {
    const list = occasionList([occasion({ id: 'x', deleted: true }), occasion({ id: 'y', date: '1405-09-25', repeatYear: false })], today)
    expect(list.map((v) => v.occasion.id)).toEqual(['y'])
  })

  it('carries the type through untouched for the icon', () => {
    const list = occasionList([occasion({ id: 'b', type: 'birthday' }), occasion({ id: 'c', type: undefined })], today)
    expect(list[0].occasion.type).toBe('birthday')
    expect(list[1].occasion.type).toBeUndefined()
  })
})
