// ─── اسلایس reducer، merge و یادآورهای فیچر تسک‌ها ────────────────────────────

import { now } from '../../../core/clock'
import { isoFromDate, localTime } from '../../../core/jalali'
import type { ReminderItem } from '../../../core/ports/notifications'
import { uid } from '../../../core/uid'
import { mergeRecords } from '../../../core/sync'
import { completeTask, uncompleteTask } from './taskLogic'
import { makeList, makeTask, type List, type Subtask, type Task, type TasksAction, type TasksState } from './types'

const touch = <T extends { updatedAt: number }>(x: T): T => ({ ...x, updatedAt: now() })

/** اگر تغییر واقعی نرسد همان آبجکت قبلی برمی‌گردد */
function mapTask(state: TasksState, id: string, fn: (t: Task) => Task): TasksState {
  let changed = false
  const tasks = state.tasks.map((t) => {
    if (t.id !== id) return t
    changed = true
    return touch(fn(t))
  })
  return changed ? { ...state, tasks } : state
}

export function tasksReducer(state: TasksState, a: TasksAction): TasksState {
  switch (a.type) {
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
  }
}

export function mergeTasksSlice(local: TasksState, remote: TasksState): TasksState {
  return {
    lists: mergeRecords<List>(local.lists, remote.lists),
    tasks: mergeRecords<Task>(local.tasks, remote.tasks),
  }
}

const SOON_MS = 60_000

/** یادآورهای تسک‌های ساعت‌دار امروز که اکنون در پنجره‌ی یادآوری هستند */
export function selectTaskReminders(state: TasksState, nowDate: Date = new Date()): ReminderItem[] {
  const today = isoFromDate(nowDate)
  const nowMs = nowDate.getTime()
  const out: ReminderItem[] = []

  for (const t of state.tasks) {
    if (t.deleted || t.done || !t.dueDate || !t.dueTime) continue
    if (t.dueDate !== today) continue
    const at = localTime(t.dueDate, t.dueTime).getTime()
    if (at <= nowMs + SOON_MS) {
      out.push({ key: `task:${t.id}:${t.dueDate}`, title: t.title, body: 'موعد این تسک رسیده است', at })
    }
  }
  return out
}
