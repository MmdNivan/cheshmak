import { describe, expect, it } from 'vitest'
import { completeTask, makeTask } from './store'
import type { Task } from './types'

// مبنای تقویمی: ۲۲ آذر ۱۴۰۵ = یکشنبه
const today = '1405-09-22'

/** تسک روزانه‌ی تکرارشونده با موعد ۲۰ آذر و همان مبنا */
function daily(fields: Partial<Task> = {}): Task {
  return makeTask({ title: 'تمرین', dueDate: '1405-09-20', recBase: '1405-09-20', recurrence: { unit: 'day', interval: 1 }, ...fields })
}

describe('completeTask', () => {
  it('non-recurring task is marked done', () => {
    const r = completeTask(makeTask({ title: 'x', dueDate: today }), today)
    expect(r.done).toBe(true)
    expect(r.completedAt).toBeTypeOf('number')
  })

  it('recurring task done on its due day moves to tomorrow and reopens', () => {
    const r = completeTask(daily({ dueDate: today }), today)
    expect(r.done).toBe(false)
    expect(r.completedAt).toBeUndefined()
    expect(r.dueDate).toBe('1405-09-23')
    expect(r.recBase).toBe('1405-09-20')
  })

  it('overdue recurring task jumps to the first round that is not past', () => {
    expect(completeTask(daily(), today).dueDate).toBe('1405-09-22')
    expect(completeTask(daily(), '1405-09-24').dueDate).toBe('1405-09-24')
  })

  it('resets subtasks for the next round', () => {
    const t = daily({ subtasks: [{ id: 'a', title: 's', done: true }] })
    expect(completeTask(t, today).subtasks[0].done).toBe(false)
  })

  it('monthly on the 31st returns to the 31st after short months', () => {
    const t = makeTask({
      title: 'x', dueDate: '1405-12-29', recBase: '1405-06-31',
      recurrence: { unit: 'month', interval: 1 },
    })
    expect(completeTask(t, '1405-12-29').dueDate).toBe('1406-01-31')
  })

  it('ends when the until date has passed', () => {
    const t = daily({ dueDate: '1405-09-21', recurrence: { unit: 'day', interval: 1, until: '1405-09-21' } })
    const r = completeTask(t, today)
    expect(r.done).toBe(true)
    expect(r.dueDate).toBe('1405-09-21')
  })
})
