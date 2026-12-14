import { describe, expect, it } from 'vitest'
import { selectTaskReminders } from './taskSlice'
import type { Task } from './types'

// یکشنبه ۲۲ آذر ۱۴۰۵ = ۱۳ دسامبر ۲۰۲۶
const day = '1405-09-22'
const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m, 0, 0)

function task(p: Partial<Task>): Task {
  return { id: 't', title: 'T', listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: 0, updatedAt: 0, deleted: false, ...p }
}

describe('selectTaskReminders', () => {
  it('returns nothing when nothing is due', () => {
    expect(selectTaskReminders({ lists: [], tasks: [] }, at(10))).toEqual([])
  })

  it('fires a task at its due time, shortly before, and within 12 hours after', () => {
    const s = { lists: [], tasks: [task({ dueDate: day, dueTime: '10:00' })] }
    expect(selectTaskReminders(s, at(10)).map((d) => d.key)).toEqual([`task:t:${day}`])
    expect(selectTaskReminders(s, at(9, 59))).toHaveLength(1)
    expect(selectTaskReminders(s, at(9, 58))).toEqual([])
    expect(selectTaskReminders(s, at(21, 59))).toHaveLength(1)
  })

  it('skips done, deleted, dateless, and other-day tasks', () => {
    const s = {
      lists: [],
      tasks: [
        task({ id: 'a', dueDate: day, dueTime: '10:00', done: true }),
        task({ id: 'b', dueDate: day, dueTime: '10:00', deleted: true }),
        task({ id: 'c', dueDate: day }),
        task({ id: 'd', dueDate: '1405-09-23', dueTime: '10:00' }),
      ],
    }
    expect(selectTaskReminders(s, at(10))).toEqual([])
  })
})
