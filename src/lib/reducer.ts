// ─── reducer خالص: تمام تغییرهای state از اینجا می‌گذرد ────────────────────────

import { emptyState, now, uid } from './types'
import type { AppState, Habit, HabitChecks, HabitEvents, List, Occasion, OccasionType, Priority, Subtask, Task } from './types'
import { completeTask, makeHabit, makeList, makeTask, uncompleteTask } from './store'
import { addEvent, dailyTarget } from './habitCore'
import { isChecked } from './habits'
import type { ISODate } from './jalali'

export type Action =
  | { type: 'load'; state: AppState }
  | { type: 'reset' }
  | { type: 'addTask'; listId: string; title: string; dueDate?: ISODate; priority?: Priority }
  | { type: 'updateTask'; id: string; patch: Partial<Task> }
  | { type: 'toggleTask'; id: string; today: ISODate }
  | { type: 'deleteTask'; id: string }
  | { type: 'addSubtask'; id: string; title: string }
  | { type: 'toggleSubtask'; id: string; subId: string }
  | { type: 'deleteSubtask'; id: string; subId: string }
  | { type: 'addList'; name: string; color: string }
  | { type: 'updateList'; id: string; patch: Partial<List> }
  | { type: 'deleteList'; id: string }
  | { type: 'addHabit'; name: string; color: string; targetPerWeek: number; reminderTime?: string; perDay?: number; startDate?: string; endDate?: string; weekdays?: number[] }
  | { type: 'updateHabit'; id: string; patch: Partial<Habit> }
  | { type: 'deleteHabit'; id: string }
  | { type: 'toggleHabit'; id: string; day: ISODate }
  | { type: 'logHabit'; id: string; day: ISODate; delta: 1 | -1 }
  | { type: 'addOccasion'; title: string; date: ISODate; repeatYear: boolean; occasionType?: OccasionType; note?: string }
  | { type: 'updateOccasion'; id: string; patch: Partial<Occasion> }
  | { type: 'deleteOccasion'; id: string }
  | { type: 'setSettings'; patch: Partial<AppState['settings']> }

const touch = <T extends { updatedAt: number }>(x: T): T => ({ ...x, updatedAt: now() })

/** اگر تغییر واقعی نرسد همان آبجکت قبلی برمی‌گردد */
function mapTask(state: AppState, id: string, fn: (t: Task) => Task): AppState {
  let changed = false
  const tasks = state.tasks.map((t) => {
    if (t.id !== id) return t
    changed = true
    return touch(fn(t))
  })
  return changed ? { ...state, tasks } : state
}

export function reducer(state: AppState, a: Action): AppState {
  switch (a.type) {
    case 'load':
      return a.state
    case 'reset':
      return emptyState()
    case 'addTask': {
      const task = makeTask({ listId: a.listId, title: a.title.trim(), dueDate: a.dueDate, priority: a.priority ?? 0 })
      if (!task.title) return state
      return { ...state, tasks: [...state.tasks, task] }
    }
    case 'updateTask':
      return mapTask(state, a.id, (t) => ({ ...t, ...a.patch }))
    case 'toggleTask':
      return mapTask(state, a.id, (t) => (t.done ? uncompleteTask(t) : completeTask(t, a.today)))
    case 'deleteTask':
      return mapTask(state, a.id, (t) => ({ ...t, deleted: true, done: false }))
    case 'addSubtask':
      return mapTask(state, a.id, (t) => ({ ...t, subtasks: [...t.subtasks, { id: uid(), title: a.title.trim(), done: false }] }))
    case 'toggleSubtask':
      return mapTask(state, a.id, (t) => ({
        ...t,
        subtasks: t.subtasks.map((s: Subtask) => (s.id === a.subId ? { ...s, done: !s.done } : s)),
      }))
    case 'deleteSubtask':
      return mapTask(state, a.id, (t) => ({ ...t, subtasks: t.subtasks.filter((s) => s.id !== a.subId) }))
    case 'addList': {
      const name = a.name.trim()
      if (!name) return state
      return { ...state, lists: [...state.lists, makeList(name, a.color)] }
    }
    case 'updateList':
      return { ...state, lists: state.lists.map((l) => (l.id === a.id ? touch({ ...l, ...a.patch }) : l)) }
    case 'deleteList':
      // تسک‌های لیست به « پیش‌فرض » برمی‌گردند
      return {
        ...state,
        lists: state.lists.map((l) => (l.id === a.id ? touch({ ...l, deleted: true }) : l)),
        tasks: state.tasks.map((t) => (t.listId === a.id ? touch({ ...t, listId: 'inbox' }) : t)),
      }
    case 'addHabit': {
      const name = a.name.trim()
      if (!name) return state
      return {
        ...state,
        habits: [makeHabit({
          name, color: a.color, targetPerWeek: a.targetPerWeek, reminderTime: a.reminderTime,
          perDay: a.perDay, startDate: a.startDate, endDate: a.endDate, weekdays: a.weekdays,
        }), ...state.habits],
      }
    }
    case 'updateHabit':
      return { ...state, habits: state.habits.map((h) => (h.id === a.id ? touch({ ...h, ...a.patch }) : h)) }
    case 'deleteHabit':
      // تیک‌ها و ضربه‌ها نگه داشته می‌شوند؛ خود رکوردِ deleted با updatedAt مانع زنده‌شدن عادت است
      return { ...state, habits: state.habits.map((h) => (h.id === a.id ? touch({ ...h, deleted: true }) : h)) }
    case 'toggleHabit': {
      const prev: HabitChecks = state.habitChecks[a.id] ?? {}
      const undone: HabitChecks = state.habitUndone[a.id] ?? {}
      const next: HabitChecks = { ...prev }
      const nextUndone: HabitChecks = { ...undone }
      if (isChecked(prev, a.day)) {
        delete next[a.day]
        nextUndone[a.day] = now()
      } else {
        next[a.day] = now()
        delete nextUndone[a.day]
      }
      return { ...state, habitChecks: { ...state.habitChecks, [a.id]: next }, habitUndone: { ...state.habitUndone, [a.id]: nextUndone } }
    }
    case 'logHabit': {
      // عادت چند بار در روز: هر ضربه یک رویداد مستقل است تا در همگام‌سازی هیچ ضربه‌ای گم نشود
      const habit = state.habits.find((h) => h.id === a.id)
      if (!habit) return state
      const prev: HabitEvents = state.habitEvents[a.id] ?? {}
      const next: HabitEvents = { ...prev }
      // روزی که به هدف رسیده، ضربه‌ی مثبت نمی‌گیرد ( سقف شمارنده )
      next[a.day] = addEvent(next[a.day], now(), a.delta, dailyTarget(habit))
      return { ...state, habitEvents: { ...state.habitEvents, [a.id]: next } }
    }
    case 'addOccasion': {
      const title = a.title.trim()
      if (!title) return state
      const t = now()
      const occasion: Occasion = { id: uid(), title, date: a.date, repeatYear: a.repeatYear, type: a.occasionType ?? 'other', note: a.note, createdAt: t, updatedAt: t, deleted: false }
      return { ...state, occasions: [...state.occasions, occasion] }
    }
    case 'updateOccasion':
      return { ...state, occasions: state.occasions.map((o) => (o.id === a.id ? touch({ ...o, ...a.patch }) : o)) }
    case 'deleteOccasion':
      return { ...state, occasions: state.occasions.map((o) => (o.id === a.id ? touch({ ...o, deleted: true }) : o)) }
    case 'setSettings':
      return { ...state, settings: { ...state.settings, ...a.patch } }
  }
}
