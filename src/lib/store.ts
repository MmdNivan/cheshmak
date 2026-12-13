// ─── سازه‌ها و تغییرهای خالص روی state ──────────────────────────────────────────

import { now, uid } from './types'
import type { Habit, List, Subtask, Task } from './types'
import { nextOccurrence, recurrenceBase } from './tasks'
import { compareISO, type ISODate } from './jalali'

/** یک تسک جدید می‌سازد؛ تغییرهای بعدی با آبجکت‌های تازه اعمال می‌شوند */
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

export function makeHabit(fields: Partial<Habit> = {}): Habit {
  const t = now()
  return {
    id: uid(),
    name: '',
    color: '#0090ff',
    targetPerWeek: 7,
    archived: false,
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

/** تیک تسک؛ اگر تکرارشونده باشد به دور بعد می‌رود و باز می‌شود */
export function completeTask(task: Task, today: ISODate): Task {
  const r = task.recurrence
  const base = recurrenceBase(task)
  if (r && base && task.dueDate) {
    // دور بعد نسبت به موعد قبلی، نه امروز: اگر دیر تیک خورده باشد دوره‌ها جا نمی‌ماند
    let next = nextOccurrence(r, base, task.dueDate)
    // اگر چند دور عقب افتاده، به اولین دور آینده یا امروز می‌رسیم
    for (let i = 0; i < 500 && next && compareISO(next, today) < 0; i++) {
      next = nextOccurrence(r, base, next)
    }
    if (next) {
      return { ...task, dueDate: next, recBase: base, done: false, completedAt: undefined, subtasks: resetSubtasks(task.subtasks), updatedAt: now() }
    }
  }
  return { ...task, done: true, completedAt: now(), updatedAt: now() }
}

/** با تیک خوردن تسک تکرارشونده، زیرتسک‌ها برای دور بعد باز می‌شوند */
function resetSubtasks(list: Subtask[]): Subtask[] {
  return list.map((s) => ({ ...s, done: false }))
}

export function uncompleteTask(task: Task): Task {
  return { ...task, done: false, completedAt: undefined, updatedAt: now() }
}
