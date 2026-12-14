import { describe, expect, it } from 'vitest'
import { dueNow } from './reminders'
import type { AppState } from './types'
import type { Habit } from '../../features/habits/domain'
import type { Task } from '../../features/tasks/domain'

// یکشنبه ۲۲ آذر ۱۴۰۵ = ۱۳ دسامبر ۲۰۲۶
const day = '1405-09-22'
const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m, 0, 0)

function task(p: Partial<Task>): Task {
  return { id: 't', title: 'T', listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: 0, updatedAt: 0, deleted: false, ...p }
}

function habit(p: Partial<Habit>): Habit {
  return { id: 'h', name: 'H', color: '#000', targetPerWeek: 7, archived: false, createdAt: 0, updatedAt: 0, deleted: false, ...p }
}

function state(p: Partial<AppState> = {}): AppState {
  return {
    schemaVersion: 2,
    lists: [],
    tasks: [],
    habits: [],
    events: [],
    habitChecks: {},
    habitEvents: {},
    habitUndone: {},
    tombstones: {},
    resetAt: 0,
    settings: { theme: 'system', weekStart: 0, showCompletedToday: true },
    ...p,
  }
}

describe('dueNow', () => {
  it('orders combined task and habit reminders by time', () => {
    const s = state({
      tasks: [task({ id: 'late', dueDate: day, dueTime: '09:30' })],
      habits: [habit({ reminderTime: '08:00' })],
    })
    expect(dueNow(s, at(10)).map((d) => d.title)).toEqual(['H', 'T'])
  })

  it('excludes reminders older than MAX_LATE_MS (12h)', () => {
    const s = state({ tasks: [task({ dueDate: day, dueTime: '08:00' })] })
    expect(dueNow(s, at(21, 0))).toEqual([])
  })
})
