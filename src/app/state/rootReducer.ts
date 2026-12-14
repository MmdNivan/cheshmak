// ─── reducer ریشه: ترکیب اسلایس‌های فیچرها + تنظیمات ──────────────────────────

import { CURRENT_SCHEMA_VERSION } from '../../core/sync'
import { eventsReducer, initialEventsState, type EventsAction } from '../../features/events/domain'
import { habitsReducer, initialHabitsState, type HabitsAction } from '../../features/habits/domain'
import { initialTasksState, tasksReducer, type TasksAction } from '../../features/tasks/domain'
import { defaultSettings, type AppAction, type AppState } from './types'

export function emptyState(): AppState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ...initialTasksState(),
    ...initialHabitsState(),
    ...initialEventsState(),
    settings: defaultSettings(),
  }
}

export function rootReducer(state: AppState, a: AppAction): AppState {
  switch (a.type) {
    case 'load':
      return a.state
    case 'reset':
      return emptyState()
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
    case 'deleteList':
      return { ...state, ...tasksReducer(state, a as TasksAction) }
    case 'addHabit':
    case 'updateHabit':
    case 'deleteHabit':
    case 'toggleHabit':
    case 'logHabit':
      return { ...state, ...habitsReducer(state, a as HabitsAction) }
    case 'addEvent':
    case 'updateEvent':
    case 'deleteEvent':
      return { ...state, ...eventsReducer(state, a as EventsAction) }
    default: {
      const _exhaustive: never = a
      return _exhaustive
    }
  }
}
