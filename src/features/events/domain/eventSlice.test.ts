import { describe, expect, it } from 'vitest'
import { eventsReducer, mergeEventsSlice } from './eventSlice'
import { initialEventsState } from './types'

const today = '1405-09-22'

describe('eventsReducer', () => {
  it('adds, edits, and hard-deletes an event with a tombstone', () => {
    let s = eventsReducer(initialEventsState(), { type: 'addEvent', title: '  تولد مادر  ', date: '1385-06-31', repeatYear: true }).state
    expect(s.events[0]).toMatchObject({ title: 'تولد مادر', date: '1385-06-31', repeatYear: true, type: 'other' })
    const id = s.events[0].id
    expect(eventsReducer(initialEventsState(), { type: 'addEvent', title: '   ', date: today, repeatYear: false }).state.events).toHaveLength(0)
    s = eventsReducer(s, { type: 'updateEvent', id, patch: { repeatYear: false } }).state
    expect(s.events[0].repeatYear).toBe(false)
    const del = eventsReducer(s, { type: 'deleteEvent', id })
    expect(del.state.events).toHaveLength(0)
    expect(del.tombstones?.[`event:${id}`]).toBeGreaterThan(0)
  })

  it('takes an event type and note', () => {
    const s = eventsReducer(initialEventsState(), { type: 'addEvent', title: 'تولد دوست', date: today, repeatYear: true, eventType: 'birthday', note: 'کادو یادت نره' }).state
    expect(s.events[0]).toMatchObject({ type: 'birthday', note: 'کادو یادت نره' })
  })
})

describe('mergeEventsSlice', () => {
  it('combines events from both sides and lets newer updatedAt win', () => {
    const local = { events: [{ id: 'a', title: 'قدیمی', date: today, repeatYear: true, createdAt: 1, updatedAt: 100 }] }
    const remote = { events: [{ id: 'a', title: 'جدید', date: today, repeatYear: true, createdAt: 1, updatedAt: 200 }] }
    expect(mergeEventsSlice(local, remote).state.events[0].title).toBe('جدید')
  })

  it('drops events covered by tombstones unless edited later', () => {
    const local = { events: [{ id: 'revived', title: 'برگشته', date: today, repeatYear: true, createdAt: 1, updatedAt: 300 }] }
    const remote = { events: [{ id: 'dead', title: 'حذف‌شده', date: today, repeatYear: true, createdAt: 1, updatedAt: 100 }] }
    const res = mergeEventsSlice(local, remote, { tombstones: { 'event:dead': 200, 'event:revived': 200 } })
    expect(res.state.events.map((e) => e.id)).toEqual(['revived'])
    expect(res.revivedKeys).toEqual(['event:revived'])
  })
})
