import { describe, expect, it } from 'vitest'
import { emptyState, type AppState } from './types'
import { reducer } from './reducer'

const base: AppState = emptyState()
const today = '1405-09-22'

const addTask = (s: AppState, title: string, dueDate?: string) =>
  reducer(s, { type: 'addTask', listId: 'inbox', title, dueDate })

describe('tasks', () => {
  it('ignores blank titles', () => {
    const next = addTask(base, '   ')
    expect(next.tasks).toHaveLength(0)
  })

  it('trims the title', () => {
    expect(addTask(base, '  کتاب  ').tasks[0].title).toBe('کتاب')
  })

  it('toggle marks a plain task done then undone', () => {
    let s = addTask(base, 'کتاب', today)
    const id = s.tasks[0].id
    s = reducer(s, { type: 'toggleTask', id, today })
    expect(s.tasks[0].done).toBe(true)
    s = reducer(s, { type: 'toggleTask', id, today })
    expect(s.tasks[0].done).toBe(false)
  })

  it('toggle moves a recurring task to its next round', () => {
    let s = addTask(base, 'تمرین', today)
    const id = s.tasks[0].id
    s = reducer(s, { type: 'updateTask', id, patch: { recurrence: { unit: 'day', interval: 1 }, recBase: today } })
    s = reducer(s, { type: 'toggleTask', id, today })
    expect(s.tasks[0]).toMatchObject({ done: false, dueDate: '1405-09-23' })
  })

  it('delete is soft: the record stays with deleted flag', () => {
    let s = addTask(base, 'کتاب')
    s = reducer(s, { type: 'deleteTask', id: s.tasks[0].id })
    expect(s.tasks[0].deleted).toBe(true)
  })

  it('subtasks: add, toggle, delete', () => {
    let s = addTask(base, 'کتاب')
    const id = s.tasks[0].id
    s = reducer(s, { type: 'addSubtask', id, title: 'فصل ۱' })
    const sub = s.tasks[0].subtasks[0].id
    expect(s.tasks[0].subtasks).toHaveLength(1)
    s = reducer(s, { type: 'toggleSubtask', id, subId: sub })
    expect(s.tasks[0].subtasks[0].done).toBe(true)
    s = reducer(s, { type: 'deleteSubtask', id, subId: sub })
    expect(s.tasks[0].subtasks).toHaveLength(0)
  })

  it('ignores actions for an unknown task id', () => {
    const s = reducer(base, { type: 'updateTask', id: 'nope', patch: { title: 'x' } })
    expect(s).toBe(base)
  })
})

describe('lists', () => {
  it('deleting a list sends its tasks to the inbox', () => {
    let s = reducer(base, { type: 'addList', name: 'دانشگاه', color: '#f00' })
    const listId = s.lists[1].id
    s = reducer(s, { type: 'addTask', listId, title: 'تمرین ۱' })
    s = reducer(s, { type: 'deleteList', id: listId })
    expect(s.lists.find((l) => l.id === listId)?.deleted).toBe(true)
    expect(s.tasks[0].listId).toBe('inbox')
  })
})

describe('habits', () => {
  it('keeps the reminder time when adding', () => {
    const s = reducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, reminderTime: '08:30' })
    expect(s.habits[0]).toMatchObject({ name: 'آب', reminderTime: '08:30' })
  })

  it('keeps the weekday schedule when adding', () => {
    const s = reducer(base, { type: 'addHabit', name: 'ورزش', color: '#0090ff', targetPerWeek: 3, weekdays: [2, 4, 6] })
    expect(s.habits[0]).toMatchObject({ weekdays: [2, 4, 6], targetPerWeek: 3 })
  })

  it('edits and can clear the reminder time', () => {
    let s = reducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, reminderTime: '08:30' })
    const id = s.habits[0].id
    s = reducer(s, { type: 'updateHabit', id, patch: { targetPerWeek: 5 } })
    expect(s.habits[0]).toMatchObject({ targetPerWeek: 5, reminderTime: '08:30' })
    s = reducer(s, { type: 'updateHabit', id, patch: { reminderTime: undefined } })
    expect(s.habits[0].reminderTime).toBeUndefined()
  })

  it('toggles a check, records un-checks, and keeps checks on soft delete', () => {    let s = reducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7 })
    const id = s.habits[0].id
    s = reducer(s, { type: 'toggleHabit', id, day: today })
    expect(s.habitChecks[id][today]).toBeGreaterThan(0)
    expect(s.habitUndone[id]?.[today]).toBeUndefined()
    // برداشتن تیک: تیک حذف و زمان برداشتن ثبت می‌شود
    s = reducer(s, { type: 'toggleHabit', id, day: today })
    expect(s.habitChecks[id][today]).toBeUndefined()
    expect(s.habitUndone[id][today]).toBeGreaterThan(0)
    // تیک دوباره: برداشتن پاک می‌شود
    s = reducer(s, { type: 'toggleHabit', id, day: today })
    expect(s.habitUndone[id][today]).toBeUndefined()
    // حذف عادت: رکورد به‌صورت نرم حذف می‌شود و تیک‌ها می‌مانند ( برای همگام‌سازی )
    s = reducer(s, { type: 'deleteHabit', id })
    expect(s.habits[0].deleted).toBe(true)
    expect(s.habitChecks[id]).toBeDefined()
  })

  it('a per-day habit stops taking strokes at its daily target', () => {
    let s = reducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, perDay: 3 })
    const id = s.habits[0].id
    for (let i = 0; i < 5; i++) s = reducer(s, { type: 'logHabit', id, day: today, delta: 1 })
    expect(s.habitEvents[id][today]).toHaveLength(3)
    // برداشتن تا صفر می‌رود و پایین‌تر نه: ۳ مثبت و ۳ منفی
    for (let i = 0; i < 5; i++) s = reducer(s, { type: 'logHabit', id, day: today, delta: -1 })
    expect(s.habitEvents[id][today]).toHaveLength(6)
    expect(s.habitEvents[id][today].reduce((n, e) => n + e.delta, 0)).toBe(0)
  })

  it('occasions: add, edit, soft delete', () => {
    let s = reducer(base, { type: 'addOccasion', title: '  تولد مادر  ', date: '1385-06-31', repeatYear: true })
    expect(s.occasions[0]).toMatchObject({ title: 'تولد مادر', date: '1385-06-31', repeatYear: true, type: 'other' })
    const id = s.occasions[0].id
    expect(reducer(base, { type: 'addOccasion', title: '   ', date: today, repeatYear: false }).occasions).toHaveLength(0)
    s = reducer(s, { type: 'updateOccasion', id, patch: { repeatYear: false } })
    expect(s.occasions[0].repeatYear).toBe(false)
    s = reducer(s, { type: 'deleteOccasion', id })
    expect(s.occasions[0].deleted).toBe(true)
  })

  it('occasion add takes an occasion type and note', () => {
    const s = reducer(base, { type: 'addOccasion', title: 'تولد دوست', date: today, repeatYear: true, occasionType: 'birthday', note: 'کادو یادت نره' })
    expect(s.occasions[0]).toMatchObject({ type: 'birthday', note: 'کادو یادت نره' })
  })
})

describe('settings', () => {
  it('merges the patch without dropping other fields', () => {
    const s = reducer(base, { type: 'setSettings', patch: { theme: 'dark' } })
    expect(s.settings).toMatchObject({ theme: 'dark', showCompletedToday: true })
  })
})
