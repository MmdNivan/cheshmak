// ─── اسلایس reducer، merge و یادآورهای فیچر تسک‌ها ────────────────────────────

import { now } from '../../../core/clock'
import { isoFromDate, localTime } from '../../../core/jalali'
import type { ReminderItem } from '../../../core/ports/notifications'
import {
  mergeLiveRecords,
  tombstoneKey,
  type TombstoneMap,
} from '../../../core/sync'
import { uid } from '../../../core/uid'
import { completeTask, uncompleteTask } from './taskLogic'
import { makeList, makeTask, type List, type Subtask, type Task, type TasksAction, type TasksState } from './types'

export interface SliceMergeOptions {
  tombstones?: Readonly<TombstoneMap>
  resetAt?: number
}

export interface SliceChange<TState> {
  state: TState
  tombstones?: TombstoneMap
}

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

export function tasksReducer(
  state: TasksState,
  a: TasksAction,
  _tombstones?: Readonly<TombstoneMap>,
): SliceChange<TasksState> {
  switch (a.type) {
    case 'addTask': {
      const task = makeTask({ listId: a.listId, title: a.title.trim(), dueDate: a.dueDate, priority: a.priority ?? 0 })
      if (!task.title) return { state }
      return { state: { ...state, tasks: [...state.tasks, task] } }
    }
    case 'updateTask':
      return { state: mapTask(state, a.id, (t) => ({ ...t, ...a.patch })) }
    case 'toggleTask':
      return { state: mapTask(state, a.id, (t) => (t.done ? uncompleteTask(t) : completeTask(t, a.today))) }
    case 'deleteTask': {
      if (!state.tasks.some((t) => t.id === a.id)) return { state }
      return {
        state: { ...state, tasks: state.tasks.filter((t) => t.id !== a.id) },
        tombstones: { [tombstoneKey('task', a.id)]: now() },
      }
    }
    case 'addSubtask':
      return { state: mapTask(state, a.id, (t) => ({ ...t, subtasks: [...t.subtasks, { id: uid(), title: a.title.trim(), done: false }] })) }
    case 'toggleSubtask':
      return {
        state: mapTask(state, a.id, (t) => ({
          ...t,
          subtasks: t.subtasks.map((s: Subtask) => (s.id === a.subId ? { ...s, done: !s.done } : s)),
        })),
      }
    case 'deleteSubtask':
      return { state: mapTask(state, a.id, (t) => ({ ...t, subtasks: t.subtasks.filter((s) => s.id !== a.subId) })) }
    case 'addList': {
      const name = a.name.trim()
      if (!name) return { state }
      return { state: { ...state, lists: [...state.lists, makeList(name, a.color)] } }
    }
    case 'updateList':
      return { state: { ...state, lists: state.lists.map((l) => (l.id === a.id ? touch({ ...l, ...a.patch }) : l)) } }
    case 'deleteList': {
      if (a.id === 'inbox' || !state.lists.some((l) => l.id === a.id)) return { state }
      // تسک‌های لیست به « پیش‌فرض » برمی‌گردند
      return {
        state: {
          lists: state.lists.filter((l) => l.id !== a.id),
          tasks: state.tasks.map((t) => (t.listId === a.id ? touch({ ...t, listId: 'inbox' }) : t)),
        },
        tombstones: { [tombstoneKey('list', a.id)]: now() },
      }
    }
  }
}

export function mergeTasksSlice(
  local: TasksState,
  remote: TasksState,
  options: SliceMergeOptions = {},
): { state: TasksState; revivedKeys: string[] } {
  const resetAt = options.resetAt ?? 0
  const lists = mergeLiveRecords<List>(local.lists, remote.lists, {
    type: 'list',
    tombstones: options.tombstones,
    resetAt,
    keep: (l) => l.id === 'inbox',
  })
  const aliveListIds = new Set(lists.records.map((l) => l.id))
  const tasks = mergeLiveRecords<Task>(local.tasks, remote.tasks, {
    type: 'task',
    tombstones: options.tombstones,
    resetAt,
  })
  // اگر لیستی در دستگاه دیگری حذف شده ولی تسک جدیدتر در آن مانده، تسک بدون دست‌کاری updatedAt به inbox برمی‌گردد
  const safeTasks = tasks.records.map((t) =>
    aliveListIds.has(t.listId) ? t : { ...t, listId: 'inbox' },
  )
  return {
    state: {
      lists: lists.records,
      tasks: safeTasks,
    },
    revivedKeys: [...lists.revivedKeys, ...tasks.revivedKeys],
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
