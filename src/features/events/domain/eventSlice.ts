// ─── اسلایس reducer و merge فیچر رویدادها ─────────────────────────────────────

import { now } from '../../../core/clock'
import { mergeRecords } from '../../../core/sync'
import { makeEvent, type AppEvent, type EventsAction, type EventsState } from './types'

const touch = <T extends { updatedAt: number }>(x: T): T => ({ ...x, updatedAt: now() })

export function eventsReducer(state: EventsState, a: EventsAction): EventsState {
  switch (a.type) {
    case 'addEvent': {
      const title = a.title.trim()
      if (!title) return state
      const event = makeEvent({
        title,
        date: a.date,
        repeatYear: a.repeatYear,
        type: a.eventType ?? 'other',
        note: a.note,
      })
      return { ...state, events: [...state.events, event] }
    }
    case 'updateEvent':
      return { ...state, events: state.events.map((e) => (e.id === a.id ? touch({ ...e, ...a.patch }) : e)) }
    case 'deleteEvent':
      return { ...state, events: state.events.map((e) => (e.id === a.id ? touch({ ...e, deleted: true }) : e)) }
  }
}

export function mergeEventsSlice(local: EventsState, remote: EventsState): EventsState {
  return {
    events: mergeRecords<AppEvent>(local.events, remote.events),
  }
}
