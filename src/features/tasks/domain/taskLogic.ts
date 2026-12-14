// ─── عملیات خالص روی تسک‌ها ───────────────────────────────────────────────────

import { now } from '../../../core/clock'
import { compareISO, type ISODate } from '../../../core/jalali'
import { nextOccurrence, recurrenceBase } from './recurrence'
import type { Subtask, Task } from './types'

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
