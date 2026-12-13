import { describe, expect, it } from 'vitest'
import { dueNow } from './reminders'
import type { AppState, Habit, Task } from './types'

// یکشنبه ۲۲ آذر ۱۴۰۵
const day = '1405-09-22'
// ۲۲ آذر ۱۴۰۵ = 13 دسامبر 2026؛ « ساعت ۱۰:۰۰ » همان روز
const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m, 0, 0)

function task(p: Partial<Task>): Task {
  return { id: 't', title: 'T', listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: 0, updatedAt: 0, deleted: false, ...p }
}

function habit(p: Partial<Habit>): Habit {
  return { id: 'h', name: 'H', color: '#000', targetPerWeek: 7, archived: false, createdAt: 0, updatedAt: 0, deleted: false, ...p }
}

function state(p: Partial<AppState> = {}): AppState {
  return { schemaVersion: 1, lists: [], tasks: [], habits: [], occasions: [], habitChecks: {}, habitEvents: {}, habitUndone: {}, settings: { theme: 'system', weekStart: 0, showCompletedToday: true }, ...p }
}

describe('dueNow', () => {
  it('returns nothing when nothing is due', () => {
    expect(dueNow(state(), at(10))).toEqual([])
  })

  it('fires a task at its due time', () => {
    const s = state({ tasks: [task({ dueDate: day, dueTime: '10:00' })] })
    expect(dueNow(s, at(10)).map((d) => d.key)).toEqual([`task:t:${day}`])
  })

  it('fires shortly before the due time so nothing is missed', () => {
    const s = state({ tasks: [task({ dueDate: day, dueTime: '10:00' })] })
    expect(dueNow(s, at(9, 59))).toHaveLength(1)
  })

  it('does not fire long before the due time', () => {
    const s = state({ tasks: [task({ dueDate: day, dueTime: '10:00' })] })
    expect(dueNow(s, at(9, 58))).toEqual([])
  })

  it('still fires within 12 hours after the due time', () => {
    const s = state({ tasks: [task({ dueDate: day, dueTime: '10:00' })] })
    expect(dueNow(s, at(21, 59))).toHaveLength(1)
  })

  it('skips done, deleted and dateless tasks', () => {
    const s = state({
      tasks: [
        task({ id: 'a', dueDate: day, dueTime: '10:00', done: true }),
        task({ id: 'b', dueDate: day, dueTime: '10:00', deleted: true }),
        task({ id: 'c', dueDate: day }),
      ],
    })
    expect(dueNow(s, at(10))).toEqual([])
  })

  it('skips tasks due on another day', () => {
    const s = state({ tasks: [task({ dueDate: '1405-09-23', dueTime: '10:00' })] })
    expect(dueNow(s, at(10))).toEqual([])
  })

  it('fires a habit reminder unless checked today', () => {
    const s = state({ habits: [habit({ reminderTime: '10:00' })] })
    expect(dueNow(s, at(10)).map((d) => d.key)).toEqual([`habit:h:${day}`])
    const checked = state({ habits: [habit({ reminderTime: '10:00' })], habitChecks: { h: { [day]: 1 } } })
    expect(dueNow(checked, at(10))).toEqual([])
  })

  it('orders by time', () => {
    const s = state({
      tasks: [task({ id: 'late', dueDate: day, dueTime: '09:30' })],
      habits: [habit({ reminderTime: '08:00' })],
    })
    expect(dueNow(s, at(10)).map((d) => d.title)).toEqual(['H', 'T'])
  })
})
