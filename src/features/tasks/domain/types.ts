// ─── مدل دامنه‌ی تسک‌ها و لیست‌ها ──────────────────────────────────────────────

import { now } from '../../../core/clock'
import type { ISODate } from '../../../core/jalali'
import { uid } from '../../../core/uid'

export type Priority = 0 | 1 | 2 | 3 // 0 = بدون اولویت، 3 = فوری

export interface List {
  id: string
  name: string
  color: string
  sortOrder: number
  createdAt: number
  updatedAt: number
  /** فقط برای سازگاری خواندن داده‌های قدیمی؛ در نسخه‌ی ۲ حذف واقعی با tombstone انجام می‌شود */
  deleted?: boolean
}

export type RepeatUnit = 'day' | 'week' | 'month' | 'year'

/** الگوی تکرار؛ با تاریخ جلالی تفسیر می‌شود تا «ماهانه» روی ۳۱ ماه درست بماند. */
export interface Recurrence {
  unit: RepeatUnit
  /** هر چند واحد یک‌بار؛ 1 = هر روز/هفته/… */
  interval: number
  /** فقط برای هفته: کدام روزهای هفته ( 0 = شنبه … 6 = جمعه ). خالی = بر اساس dueDate */
  weekdays?: number[]
  /** تاریخ پایان تکرار ( 'YYYY-MM-DD' جلالی )؛ اختیاری */
  until?: string
}

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Task {
  id: string
  title: string
  note?: string
  listId: string
  priority: Priority
  /** 'YYYY-MM-DD' جلالی */
  dueDate?: string
  /** 'HH:MM' به وقت محلی */
  dueTime?: string
  done: boolean
  completedAt?: number
  recurrence?: Recurrence
  /** تاریخ شروع تکرار؛ مبنای محاسبه‌ی « هر n روز/ماه ». با جلو رفتن تسک عوض نمی‌شود */
  recBase?: string
  subtasks: Subtask[]
  createdAt: number
  updatedAt: number
  /** فقط برای سازگاری خواندن داده‌های قدیمی؛ در نسخه‌ی ۲ حذف واقعی با tombstone انجام می‌شود */
  deleted?: boolean
}

export interface TasksState {
  lists: List[]
  tasks: Task[]
}

export type TasksAction =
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

export function defaultInboxList(): List {
  const t = now()
  return {
    id: 'inbox',
    name: 'پیش‌فرض',
    color: '#8d8d8d',
    sortOrder: 0,
    createdAt: t,
    updatedAt: t,
    deleted: false,
  }
}

export function makeTask(fields: Partial<Task> = {}): Task {
  const t = now()
  return {
    id: uid(),
    title: '',
    listId: 'inbox',
    priority: 0,
    done: false,
    subtasks: [],
    createdAt: t,
    updatedAt: t,
    deleted: false,
    ...fields,
  }
}

export function makeList(name: string, color: string): List {
  const t = now()
  return { id: uid(), name, color, sortOrder: t, createdAt: t, updatedAt: t, deleted: false }
}

export function initialTasksState(): TasksState {
  return {
    lists: [defaultInboxList()],
    tasks: [],
  }
}
