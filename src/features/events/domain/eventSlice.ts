// ─── اسلایس reducer و merge فیچر رویدادها ─────────────────────────────────────

import { now } from '../../../core/clock'
import {
  mergeLiveRecords,
  tombstoneKey,
  type TombstoneMap,
} from '../../../core/sync'
import { makeEvent, type AppEvent, type EventsAction, type EventsState } from './types'

export interface SliceMergeOptions {
  tombstones?: Readonly<TombstoneMap>
  resetAt?: number
}

export interface SliceChange<TState> {
  state: TState
  tombstones?: TombstoneMap
}

const touch = <T extends { updatedAt: number }>(x: T): T => ({ ...x, updatedAt: now() })

export function eventsReducer(
  state: EventsState,
  a: EventsAction,
  _tombstones?: Readonly<TombstoneMap>,
): SliceChange<EventsState> {
  switch (a.type) {
    case 'addEvent': {
      const title = a.title.trim()
      if (!title) return { state }
      const event = makeEvent({
        title,
        date: a.date,
        repeatYear: a.repeatYear,
        type: a.eventType ?? 'other',
        note: a.note,
      })
      return { state: { events: [...state.events, event] } }
    }
    case 'updateEvent':
      return { state: { events: state.events.map((e) => (e.id === a.id ? touch({ ...e, ...a.patch }) : e)) } }
    case 'deleteEvent': {
      if (!state.events.some((e) => e.id === a.id)) return { state }
      return {
        state: { events: state.events.filter((e) => e.id !== a.id) },
        tombstones: { [tombstoneKey('event', a.id)]: now() },
      }
    }
  }
}

export function mergeEventsSlice(
  local: EventsState,
  remote: EventsState,
  options: SliceMergeOptions = {},
): { state: EventsState; revivedKeys: string[] } {
  const merged = mergeLiveRecords<AppEvent>(local.events, remote.events, {
    type: 'event',
    tombstones: options.tombstones,
    resetAt: options.resetAt,
  })
  return {
    state: { events: merged.records },
    revivedKeys: merged.revivedKeys,
  }
}
