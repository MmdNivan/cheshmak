import { describe, expect, it } from 'vitest'
import type { Habit } from '../../features/habits/domain'
import type { Task } from '../../features/tasks/domain'
import { dueNow, MAX_UPCOMING_REMINDERS, upcoming } from './reminders'
import type { AppState } from './types'

// یکشنبه ۲۲ آذر ۱۴۰۵ = ۱۳ دسامبر ۲۰۲۶
const day = '1405-09-22'
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m, 0, 0)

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
    expect(dueNow(s, at(13, 10)).map((d) => d.title)).toEqual(['H', 'T'])
  })

  it('excludes reminders older than MAX_LATE_MS (12h)', () => {
    const s = state({ tasks: [task({ dueDate: day, dueTime: '08:00' })] })
    expect(dueNow(s, at(13, 21, 0))).toEqual([])
  })
})

describe('upcoming', () => {
  it('collects future tasks and scheduled habits strictly within the 7-day window in chronological order', () => {
    const s = state({
      tasks: [
        task({ id: 'past', title: 'گذشته', dueDate: day, dueTime: '08:00' }),
        task({ id: 'tom', title: 'فردا', dueDate: '1405-09-23', dueTime: '10:00' }),
        task({ id: 'done', title: 'انجام‌شده', dueDate: '1405-09-24', dueTime: '10:00', done: true }),
        task({ id: 'far', title: 'دور', dueDate: '1405-10-05', dueTime: '10:00' }),
      ],
      habits: [
        habit({ id: 'h1', name: 'ورزش', reminderTime: '07:30', weekdays: [3] }), // فقط سه‌شنبه‌ها ( ۲۴ آذر )
        habit({ id: 'h2', name: 'آرشیو', reminderTime: '09:00', archived: true }),
      ],
    })

    const list = upcoming(s, at(13, 9, 0), 7)
    expect(list.map((x) => x.key)).toEqual([
      `task:tom:1405-09-23`,
      `habit:h1:1405-09-24`,
    ])
  })

  it('skips today habit reminder once daily target is already met', () => {
    const s = state({
      habits: [habit({ id: 'h1', name: 'مطالعه', reminderTime: '20:00' })],
      habitChecks: { h1: { [day]: 100 } },
    })
    const list = upcoming(s, at(13, 9, 0), 2)
    expect(list.map((x) => x.key)).toEqual([`habit:h1:1405-09-23`])
  })

  it('caps upcoming reminders to the nearest maxCount items to stay well below Android alarm limits', () => {
    const manyHabits = Array.from({ length: 20 }, (_, i) =>
      habit({ id: `h${i}`, name: `عادت ${i}`, reminderTime: `${String(8 + (i % 10)).padStart(2, '0')}:00` }),
    )
    const s = state({ habits: manyHabits })
    const list = upcoming(s, at(13, 7, 0), 7)
    expect(list).toHaveLength(MAX_UPCOMING_REMINDERS)
    // نزدیک‌ترین زمان‌ها حفظ شده‌اند
    for (let i = 1; i < list.length; i++) {
      expect(list[i].at).toBeGreaterThanOrEqual(list[i - 1].at)
    }
  })
})
