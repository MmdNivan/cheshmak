// ─── reducer ریشه: ترکیب اسلایس‌های فیچرها + تنظیمات + tombstone/resetAt ──────

import { now } from '../../core/clock'
import { CURRENT_SCHEMA_VERSION, mergeTombstones } from '../../core/sync'
import { eventsReducer, initialEventsState, type EventsAction, type SliceChange } from '../../features/events/domain'
import { habitsReducer, initialHabitsState, type HabitsAction } from '../../features/habits/domain'
import { initialTasksState, tasksReducer, type TasksAction } from '../../features/tasks/domain'
import { defaultSettings, type AppAction, type AppState } from './types'

export function emptyState(): AppState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ...initialTasksState(),
    ...initialHabitsState(),
    ...initialEventsState(),
    tombstones: {},
    resetAt: 0,
    settings: defaultSettings(),
  }
}

export function rootReducer(state: AppState, a: AppAction): AppState {
  switch (a.type) {
    case 'load':
      return a.state
    case 'reset': {
      const resetAt = Math.max(now(), (state.resetAt ?? 0) + 1)
      return { ...emptyState(), resetAt }
    }
    case 'setSettings':
      return { ...state, settings: { ...state.settings, ...a.patch } }
    case 'addTask':
    case 'updateTask':
    case 'toggleTask':
    case 'deleteTask':
    case 'addSubtask':
    case 'toggleSubtask':
    case 'deleteSubtask':
    case 'addList':
    case 'updateList':
    case 'deleteList': {
      const res: SliceChange<Pick<AppState, 'lists' | 'tasks'>> = tasksReducer(state, a as TasksAction, state.tombstones)
      if (res.state === state && !res.tombstones) return state
      return {
        ...state,
        ...res.state,
        tombstones: res.tombstones ? mergeTombstones(state.tombstones, res.tombstones) : state.tombstones,
      }
    }
    case 'addHabit':
    case 'updateHabit':
    case 'deleteHabit':
    case 'toggleHabit':
    case 'logHabit': {
      const res = habitsReducer(state, a as HabitsAction, state.tombstones)
      if (res.state === state && !res.tombstones) return state
      return {
        ...state,
        ...res.state,
        tombstones: res.tombstones ? mergeTombstones(state.tombstones, res.tombstones) : state.tombstones,
      }
    }
    case 'addEvent':
    case 'updateEvent':
    case 'deleteEvent': {
      const res = eventsReducer(state, a as EventsAction, state.tombstones)
      if (res.state === state && !res.tombstones) return state
      return {
        ...state,
        ...res.state,
        tombstones: res.tombstones ? mergeTombstones(state.tombstones, res.tombstones) : state.tombstones,
      }
    }
    default: {
      const _exhaustive: never = a
      return _exhaustive
    }
  }
}
