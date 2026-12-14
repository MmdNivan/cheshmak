import { describe, expect, it } from 'vitest'
import { eventList, isPastEvent, nextEventDate } from './eventLogic'
import type { AppEvent } from './types'

// امروز = یکشنبه ۲۲ آذر ۱۴۰۵
const today = '1405-09-22'

function ev(p: Partial<AppEvent> = {}): AppEvent {
  return { id: 'o', title: 'تولد', date: '1385-06-31', repeatYear: true, createdAt: 0, updatedAt: 0, deleted: false, ...p }
}

describe('nextEventDate', () => {
  it('shows a yearly event on its next coming year', () => {
    expect(nextEventDate(ev({ date: '1385-06-31' }), today)).toBe('1406-06-31')
  })

  it('stays on the same day when today is the day, then moves a year', () => {
    expect(nextEventDate(ev({ date: '1405-09-22' }), today)).toBe('1405-09-22')
    expect(nextEventDate(ev({ date: '1405-09-22' }), '1405-09-23')).toBe('1406-09-22')
  })

  it('a non-repeating event always shows its own date, past or not', () => {
    expect(nextEventDate(ev({ date: '1405-09-20', repeatYear: false }), today)).toBe('1405-09-20')
    expect(nextEventDate(ev({ date: '1405-09-22', repeatYear: false }), today)).toBe(today)
    expect(nextEventDate(ev({ date: '1405-10-01', repeatYear: false }), today)).toBe('1405-10-01')
  })

  it('returns to the 30th of Esfand after the leap year, not stuck on the 29th', () => {
    expect(nextEventDate(ev({ date: '1403-12-30' }), '1404-01-01')).toBe('1404-12-29')
    expect(nextEventDate(ev({ date: '1403-12-30' }), '1408-01-01')).toBe('1408-12-30')
  })

  it('gives up 200 years ahead for a very old date', () => {
    expect(nextEventDate(ev({ date: '1000-01-01' }), today)).toBe('1200-01-01')
  })
})

describe('isPastEvent', () => {
  it('flags a non-repeating event whose day is before today', () => {
    expect(isPastEvent({ repeatYear: false }, '1405-09-20', today)).toBe(true)
    expect(isPastEvent({ repeatYear: false }, today, today)).toBe(false)
    expect(isPastEvent({ repeatYear: false }, '1405-10-01', today)).toBe(false)
    expect(isPastEvent({ repeatYear: true }, '1406-06-31', today)).toBe(false)
  })
})

describe('eventList', () => {
  it('sorts by coming date and measures years and days', () => {
    const list = eventList(
      [ev({ id: 'b', date: '1385-06-31' }), ev({ id: 'a', date: '1405-09-25', repeatYear: false })],
      today,
    )
    expect(list.map((v) => v.event.id)).toEqual(['a', 'b'])
    expect(list[0]).toMatchObject({ date: '1405-09-25', years: 0, daysUntil: 3, past: false })
    expect(list[1]).toMatchObject({ date: '1406-06-31', years: 21, daysUntil: 283, past: false })
  })

  it('keeps a past one-time event, flagged, at the end of the list', () => {
    const list = eventList(
      [ev({ id: 'old', date: '1405-01-01', repeatYear: false }), ev({ id: 'soon', date: '1405-09-25', repeatYear: false })],
      today,
    )
    expect(list.map((v) => v.event.id)).toEqual(['soon', 'old'])
    expect(list[1]).toMatchObject({ date: '1405-01-01', daysUntil: -267, past: true })
    expect(list[0].past).toBe(false)
  })

  it('drops deleted events', () => {
    const list = eventList([ev({ id: 'x', deleted: true }), ev({ id: 'y', date: '1405-09-25', repeatYear: false })], today)
    expect(list.map((v) => v.event.id)).toEqual(['y'])
  })

  it('carries the type through untouched for the icon', () => {
    const list = eventList([ev({ id: 'b', type: 'birthday' }), ev({ id: 'c', type: undefined })], today)
    expect(list[0].event.type).toBe('birthday')
    expect(list[1].event.type).toBeUndefined()
  })
})
