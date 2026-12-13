import { describe, expect, it } from 'vitest'
import { mergeHabitChecks, mergeRecords, mergeStates, normalize } from './merge'
import { emptyState, type AppState, type HabitChecks, type List, type Task } from './types'

const at = 1_000 // زمان پایه

function list(p: Partial<List> = {}): List {
  return { id: 'l', name: 'لیست', color: '#000', sortOrder: 0, createdAt: at, updatedAt: at, deleted: false, ...p }
}

function task(p: Partial<Task> = {}): Task {
  return { id: 't', title: 'T', listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: at, updatedAt: at, deleted: false, ...p }
}

function withTasks(tasks: Task[], extra: Partial<AppState> = {}): AppState {
  return { ...emptyState(), tasks, ...extra }
}

describe('mergeRecords', () => {
  it('keeps both when ids differ', () => {
    expect(mergeRecords([list({ id: 'a' })], [list({ id: 'b' })])).toHaveLength(2)
  })

  it('newer updatedAt wins regardless of side', () => {
    const local = list({ id: 'x', name: 'محلی', updatedAt: 200 })
    const remote = list({ id: 'x', name: 'دور', updatedAt: 300 })
    expect(mergeRecords([local], [remote])[0].name).toBe('دور')
    expect(mergeRecords([remote], [local])[0].name).toBe('دور')
  })

  it('on equal timestamps the remote version wins ( it is the reference )', () => {
    const local = list({ id: 'x', name: 'محلی', updatedAt: 300 })
    const remote = list({ id: 'x', name: 'دور', updatedAt: 300 })
    expect(mergeRecords([local], [remote])[0].name).toBe('دور')
  })

  it('a deleted record beats an older edit and does not come back', () => {
    const local = task({ id: 't', title: 'ویرایش قدیمی', updatedAt: 100 })
    const remote = task({ id: 't', deleted: true, updatedAt: 500 })
    expect(mergeRecords([local], [remote])[0]).toMatchObject({ deleted: true })
  })

  it('an edit newer than the deletion revives the record', () => {
    const local = task({ id: 't', deleted: true, updatedAt: 100 })
    const remote = task({ id: 't', deleted: false, updatedAt: 500 })
    expect(mergeRecords([local], [remote])[0].deleted).toBe(false)
  })
})

describe('mergeHabitChecks', () => {
  it('a newer check beats an older un-check', () => {
    const r = mergeHabitChecks({ d: 200 }, {}, {}, { d: 100 })
    expect(r.checked.d).toBe(200)
    expect(r.undone.d).toBeUndefined()
  })

  it('a newer un-check beats an older check', () => {
    const r = mergeHabitChecks({}, { d: 200 }, { d: 100 }, {})
    expect(r.checked.d).toBeUndefined()
    expect(r.undone.d).toBe(200)
  })

  it('a check only on one side is kept', () => {
    expect(mergeHabitChecks({ d: 100 }, {}, {}, {}).checked.d).toBe(100)
    expect(mergeHabitChecks({}, {}, { d: 100 }, {}).checked.d).toBe(100)
  })

  it('keeps the newer of two checks', () => {
    expect(mergeHabitChecks({ d: 100 }, {}, { d: 300 }, {}).checked.d).toBe(300)
  })

  it('handles days independently', () => {
    const r = mergeHabitChecks({ a: 100, b: 100 }, { c: 100 }, { a: 50 }, { b: 500, c: 50 })
    expect(r.checked).toEqual({ a: 100 })
    expect(r.undone).toEqual({ b: 500, c: 100 })
  })
})

describe('mergeStates', () => {
  it('combines tasks added on two devices', () => {
    const local = withTasks([task({ id: 'a', title: 'از لب‌تاپ' })])
    const remote = withTasks([task({ id: 'b', title: 'از گوشی' })])
    const merged = mergeStates(local, remote)
    expect(merged.tasks.map((t) => t.id).sort()).toEqual(['a', 'b'])
  })

  it('keeps local ( device ) settings', () => {
    const local = withTasks([], { settings: { ...emptyState().settings, theme: 'dark' } })
    const remote = withTasks([], { settings: { ...emptyState().settings, theme: 'light' } })
    expect(mergeStates(local, remote).settings.theme).toBe('dark')
  })

  it('keeps the inbox even when the remote has no lists', () => {
    const local = emptyState()
    const remote = { ...emptyState(), lists: [] }
    const merged = mergeStates(local, remote)
    expect(merged.lists.map((l) => l.id)).toContain('inbox')
  })

  it('drops un-checks that are older than the surviving check', () => {
    const local = { ...emptyState(), habitChecks: { h: { d: 100 } }, habitUndone: {} }
    const remote = { ...emptyState(), habitChecks: {}, habitUndone: { h: { d: 50 } } }
    const m = mergeStates(local, remote)
    expect(m.habitChecks.h.d).toBe(100)
    expect(m.habitUndone.h?.d).toBeUndefined()
  })
})

describe('normalize', () => {
  it('returns an empty state for garbage', () => {
    // createdAt/updatedAt هر بار تغییر می‌کنند؛ فقط ساختار مقایسه می‌شود
    const shape = (s: AppState) => ({ ...s, lists: s.lists.map((l) => l.id) })
    const base = shape(emptyState())
    expect(shape(normalize(null))).toEqual(base)
    expect(shape(normalize('x'))).toEqual(base)
    expect(shape(normalize({ foo: 1 }))).toEqual(base)
  })

  it('fills missing collections and keeps settings', () => {
    const n = normalize({ lists: [], tasks: [], habits: [], habitChecks: {}, settings: { ...emptyState().settings, theme: 'dark' } })
    expect(n.habitUndone).toEqual({})
    expect(n.lists[0].id).toBe('inbox')
    expect(n.settings.theme).toBe('dark')
  })

  it('fills missing habitUndone on old data', () => {
    const legacy = { ...emptyState(), habitChecks: { h: { d: 100 } as HabitChecks } }
    delete (legacy as Partial<AppState>).habitUndone
    expect(normalize(legacy).habitUndone).toEqual({})
  })
})
