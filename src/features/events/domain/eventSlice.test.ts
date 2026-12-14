import { describe, expect, it } from 'vitest'
import { eventsReducer, mergeEventsSlice } from './eventSlice'
import { initialEventsState } from './types'

const today = '1405-09-22'

describe('eventsReducer', () => {
  it('adds, edits, and soft deletes an event', () => {
    let s = eventsReducer(initialEventsState(), { type: 'addEvent', title: '  تولد مادر  ', date: '1385-06-31', repeatYear: true })
    expect(s.events[0]).toMatchObject({ title: 'تولد مادر', date: '1385-06-31', repeatYear: true, type: 'other' })
    const id = s.events[0].id
    expect(eventsReducer(initialEventsState(), { type: 'addEvent', title: '   ', date: today, repeatYear: false }).events).toHaveLength(0)
    s = eventsReducer(s, { type: 'updateEvent', id, patch: { repeatYear: false } })
    expect(s.events[0].repeatYear).toBe(false)
    s = eventsReducer(s, { type: 'deleteEvent', id })
    expect(s.events[0].deleted).toBe(true)
  })

  it('takes an event type and note', () => {
    const s = eventsReducer(initialEventsState(), { type: 'addEvent', title: 'تولد دوست', date: today, repeatYear: true, eventType: 'birthday', note: 'کادو یادت نره' })
    expect(s.events[0]).toMatchObject({ type: 'birthday', note: 'کادو یادت نره' })
  })
})

describe('mergeEventsSlice', () => {
  it('combines events from both sides and lets newer updatedAt win', () => {
    const local = { events: [{ id: 'a', title: 'قدیمی', date: today, repeatYear: true, createdAt: 1, updatedAt: 100, deleted: false }] }
    const remote = { events: [{ id: 'a', title: 'جدید', date: today, repeatYear: true, createdAt: 1, updatedAt: 200, deleted: false }] }
    expect(mergeEventsSlice(local, remote).events[0].title).toBe('جدید')
  })
})
