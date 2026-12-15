import { describe, expect, it } from 'vitest'
import { tasksReducer, mergeTasksSlice } from './taskSlice'
import { initialTasksState, type List, type Task, type TasksState } from './types'

const base: TasksState = initialTasksState()
const today = '1405-09-22'

const addTask = (s: TasksState, title: string, dueDate?: string) =>
  tasksReducer(s, { type: 'addTask', listId: 'inbox', title, dueDate }).state

describe('tasksReducer', () => {
  it('ignores blank titles and trims valid titles', () => {
    expect(addTask(base, '   ').tasks).toHaveLength(0)
    expect(addTask(base, '  کتاب  ').tasks[0].title).toBe('کتاب')
  })

  it('toggle marks a plain task done then undone', () => {
    let s = addTask(base, 'کتاب', today)
    const id = s.tasks[0].id
    s = tasksReducer(s, { type: 'toggleTask', id, today }).state
    expect(s.tasks[0].done).toBe(true)
    s = tasksReducer(s, { type: 'toggleTask', id, today }).state
    expect(s.tasks[0].done).toBe(false)
  })

  it('toggle moves a recurring task to its next round', () => {
    let s = addTask(base, 'تمرین', today)
    const id = s.tasks[0].id
    s = tasksReducer(s, { type: 'updateTask', id, patch: { recurrence: { unit: 'day', interval: 1 }, recBase: today } }).state
    s = tasksReducer(s, { type: 'toggleTask', id, today }).state
    expect(s.tasks[0]).toMatchObject({ done: false, dueDate: '1405-09-23' })
  })

  it('delete removes the task from live array and records a tombstone', () => {
    let s = addTask(base, 'کتاب')
    const id = s.tasks[0].id
    const res = tasksReducer(s, { type: 'deleteTask', id })
    expect(res.state.tasks).toHaveLength(0)
    expect(res.tombstones?.[`task:${id}`]).toBeGreaterThan(0)
  })

  it('subtasks: add, toggle, delete', () => {
    let s = addTask(base, 'کتاب')
    const id = s.tasks[0].id
    s = tasksReducer(s, { type: 'addSubtask', id, title: 'فصل ۱' }).state
    const sub = s.tasks[0].subtasks[0].id
    expect(s.tasks[0].subtasks).toHaveLength(1)
    s = tasksReducer(s, { type: 'toggleSubtask', id, subId: sub }).state
    expect(s.tasks[0].subtasks[0].done).toBe(true)
    s = tasksReducer(s, { type: 'deleteSubtask', id, subId: sub }).state
    expect(s.tasks[0].subtasks).toHaveLength(0)
  })

  it('ignores actions for an unknown task id', () => {
    const res = tasksReducer(base, { type: 'updateTask', id: 'nope', patch: { title: 'x' } })
    expect(res.state).toBe(base)
    expect(res.tombstones).toBeUndefined()
  })

  it('deleting a list removes it, records tombstone, sends tasks to inbox, and protects inbox', () => {
    let s = tasksReducer(base, { type: 'addList', name: 'دانشگاه', color: '#f00' }).state
    const listId = s.lists[1].id
    s = tasksReducer(s, { type: 'addTask', listId, title: 'تمرین ۱' }).state
    const del = tasksReducer(s, { type: 'deleteList', id: listId })
    expect(del.state.lists.find((l) => l.id === listId)).toBeUndefined()
    expect(del.tombstones?.[`list:${listId}`]).toBeGreaterThan(0)
    expect(del.state.tasks[0].listId).toBe('inbox')

    const inboxDel = tasksReducer(del.state, { type: 'deleteList', id: 'inbox' })
    expect(inboxDel.state).toBe(del.state)
    expect(inboxDel.tombstones).toBeUndefined()
  })
})

describe('mergeTasksSlice', () => {
  const mkTask = (p: Partial<Task>): Task => ({
    id: 't1', title: 'T', listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: 1, updatedAt: 100, ...p,
  })
  const mkList = (p: Partial<List>): List => ({
    id: 'l1', name: 'L', color: '#000', sortOrder: 1, createdAt: 1, updatedAt: 100, ...p,
  })

  it('tombstone wins over older or equal remote task, while newer edit revives it', () => {
    const local: TasksState = { lists: initialTasksState().lists, tasks: [] }
    const remoteOld: TasksState = { lists: initialTasksState().lists, tasks: [mkTask({ id: 'a', updatedAt: 100 })] }
    const remoteEqual: TasksState = { lists: initialTasksState().lists, tasks: [mkTask({ id: 'b', updatedAt: 200 })] }
    const remoteNewer: TasksState = { lists: initialTasksState().lists, tasks: [mkTask({ id: 'c', title: 'ویرایش جدید', updatedAt: 300 })] }

    const tombstones = { 'task:a': 200, 'task:b': 200, 'task:c': 200 }
    const merged = mergeTasksSlice(
      { ...local, tasks: [mkTask({ id: 'c', title: 'قدیمی', updatedAt: 100 })] },
      { ...remoteOld, tasks: [...remoteOld.tasks, ...remoteEqual.tasks, ...remoteNewer.tasks] },
      { tombstones },
    )

    expect(merged.state.tasks.map((t) => t.id)).toEqual(['c'])
    expect(merged.state.tasks[0].title).toBe('ویرایش جدید')
    expect(merged.revivedKeys).toEqual(['task:c'])
  })

  it('drops records older than or equal to resetAt while keeping inbox', () => {
    const local: TasksState = { lists: [mkList({ id: 'inbox', name: 'پیش‌فرض', updatedAt: 50 })], tasks: [mkTask({ id: 'old', updatedAt: 100 })] }
    const remote: TasksState = { lists: [mkList({ id: 'l2', updatedAt: 100 })], tasks: [mkTask({ id: 'new', updatedAt: 500 })] }

    const merged = mergeTasksSlice(local, remote, { resetAt: 200 })
    expect(merged.state.lists.map((l) => l.id)).toEqual(['inbox'])
    expect(merged.state.tasks.map((t) => t.id)).toEqual(['new'])
  })

  it('reassigns tasks whose list was deleted on another device back to inbox', () => {
    const local: TasksState = {
      lists: initialTasksState().lists,
      tasks: [],
    }
    const remote: TasksState = {
      lists: [...initialTasksState().lists, mkList({ id: 'l-deleted', name: 'قدیمی', updatedAt: 100 })],
      tasks: [mkTask({ id: 't-new', listId: 'l-deleted', updatedAt: 300 })],
    }
    const merged = mergeTasksSlice(local, remote, { tombstones: { 'list:l-deleted': 200 } })
    expect(merged.state.lists.map((l) => l.id)).toEqual(['inbox'])
    expect(merged.state.tasks).toHaveLength(1)
    expect(merged.state.tasks[0].listId).toBe('inbox')
  })
})
