import { describe, expect, it } from 'vitest'
import { tasksReducer } from './taskSlice'
import { initialTasksState, type TasksState } from './types'

const base: TasksState = initialTasksState()
const today = '1405-09-22'

const addTask = (s: TasksState, title: string, dueDate?: string) =>
  tasksReducer(s, { type: 'addTask', listId: 'inbox', title, dueDate })

describe('tasksReducer', () => {
  it('ignores blank titles and trims valid titles', () => {
    expect(addTask(base, '   ').tasks).toHaveLength(0)
    expect(addTask(base, '  کتاب  ').tasks[0].title).toBe('کتاب')
  })

  it('toggle marks a plain task done then undone', () => {
    let s = addTask(base, 'کتاب', today)
    const id = s.tasks[0].id
    s = tasksReducer(s, { type: 'toggleTask', id, today })
    expect(s.tasks[0].done).toBe(true)
    s = tasksReducer(s, { type: 'toggleTask', id, today })
    expect(s.tasks[0].done).toBe(false)
  })

  it('toggle moves a recurring task to its next round', () => {
    let s = addTask(base, 'تمرین', today)
    const id = s.tasks[0].id
    s = tasksReducer(s, { type: 'updateTask', id, patch: { recurrence: { unit: 'day', interval: 1 }, recBase: today } })
    s = tasksReducer(s, { type: 'toggleTask', id, today })
    expect(s.tasks[0]).toMatchObject({ done: false, dueDate: '1405-09-23' })
  })

  it('delete is soft: the record stays with deleted flag', () => {
    let s = addTask(base, 'کتاب')
    s = tasksReducer(s, { type: 'deleteTask', id: s.tasks[0].id })
    expect(s.tasks[0].deleted).toBe(true)
  })

  it('subtasks: add, toggle, delete', () => {
    let s = addTask(base, 'کتاب')
    const id = s.tasks[0].id
    s = tasksReducer(s, { type: 'addSubtask', id, title: 'فصل ۱' })
    const sub = s.tasks[0].subtasks[0].id
    expect(s.tasks[0].subtasks).toHaveLength(1)
    s = tasksReducer(s, { type: 'toggleSubtask', id, subId: sub })
    expect(s.tasks[0].subtasks[0].done).toBe(true)
    s = tasksReducer(s, { type: 'deleteSubtask', id, subId: sub })
    expect(s.tasks[0].subtasks).toHaveLength(0)
  })

  it('ignores actions for an unknown task id', () => {
    const s = tasksReducer(base, { type: 'updateTask', id: 'nope', patch: { title: 'x' } })
    expect(s).toBe(base)
  })

  it('deleting a list sends its tasks to the inbox', () => {
    let s = tasksReducer(base, { type: 'addList', name: 'دانشگاه', color: '#f00' })
    const listId = s.lists[1].id
    s = tasksReducer(s, { type: 'addTask', listId, title: 'تمرین ۱' })
    s = tasksReducer(s, { type: 'deleteList', id: listId })
    expect(s.lists.find((l) => l.id === listId)?.deleted).toBe(true)
    expect(s.tasks[0].listId).toBe('inbox')
  })
})
