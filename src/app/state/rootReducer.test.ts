import { describe, expect, it } from 'vitest'
import { migrateAppState } from '../../infrastructure/storage/migrations'
import { mergeStates, normalizeAppState, sameData } from './mergeStates'
import { emptyState, rootReducer } from './rootReducer'
import type { AppState } from './types'

const at = 1_000

function task(p: Partial<AppState['tasks'][number]> = {}) {
  return { id: 't', title: 'T', listId: 'inbox', priority: 0 as const, done: false, subtasks: [], createdAt: at, updatedAt: at, ...p }
}

function habit(p: Partial<AppState['habits'][number]> = {}) {
  return { id: 'h', name: 'H', color: '#000', targetPerWeek: 7, archived: false, createdAt: at, updatedAt: at, ...p }
}

function withTasks(tasks: AppState['tasks'], extra: Partial<AppState> = {}, base: AppState = emptyState()): AppState {
  return { ...base, tasks, ...extra }
}

describe('mergeStates', () => {
  it('combines tasks added on two devices', () => {
    const local = withTasks([task({ id: 'a', title: 'از لب‌تاپ' })])
    const remote = withTasks([task({ id: 'b', title: 'از گوشی' })])
    const merged = mergeStates(local, remote)
    expect(merged.tasks.map((t) => t.id).sort()).toEqual(['a', 'b'])
  })

  it('keeps local (device) settings', () => {
    const local = withTasks([], { settings: { ...emptyState().settings, theme: 'dark' } })
    const remote = withTasks([], { settings: { ...emptyState().settings, theme: 'light' } })
    expect(mergeStates(local, remote).settings.theme).toBe('dark')
  })

  it('keeps the inbox even when neither side has lists', () => {
    const local = { ...emptyState(), lists: [] }
    const remote = { ...emptyState(), lists: [] }
    const merged = mergeStates(local, remote)
    expect(merged.lists.map((l) => l.id)).toContain('inbox')
  })

  it('drops un-checks that are older than the surviving check', () => {
    const local = { ...emptyState(), habits: [habit({ id: 'h' })], habitChecks: { h: { d: 100 } }, habitUndone: {} }
    const remote = { ...emptyState(), habits: [habit({ id: 'h' })], habitChecks: {}, habitUndone: { h: { d: 50 } } }
    const m = mergeStates(local, remote)
    expect(m.habitChecks.h.d).toBe(100)
    expect(m.habitUndone.h?.d).toBeUndefined()
  })

  it('propagates deletion via tombstones, revives on newer edit, and clears revived tombstone', () => {
    const local = withTasks([], { tombstones: { 'task:dead': 500, 'task:revived': 500 } })
    const remote = withTasks([
      task({ id: 'dead', updatedAt: 400 }),
      task({ id: 'revived', title: 'برگشته', updatedAt: 600 }),
    ])
    const m = mergeStates(local, remote)
    expect(m.tasks.map((t) => t.id)).toEqual(['revived'])
    expect(m.tombstones).toEqual({ 'task:dead': 500 })
  })

  it('prunes habitChecks, habitUndone, and habitEvents for finalized deleted habits', () => {
    const local = { ...emptyState(), tombstones: { 'habit:h1': 500 } }
    const remote: AppState = {
      ...emptyState(),
      habits: [habit({ id: 'h1', updatedAt: 400 })],
      habitChecks: { h1: { '1405-09-22': 400 } },
      habitUndone: { h1: { '1405-09-21': 300 } },
      habitEvents: { h1: { '1405-09-22': [{ at: 400, delta: 1 }] } },
    }
    const m = mergeStates(local, remote)
    expect(m.habits).toEqual([])
    expect(m.habitChecks.h1).toBeUndefined()
    expect(m.habitUndone.h1).toBeUndefined()
    expect(m.habitEvents.h1).toBeUndefined()
    expect(m.tombstones['habit:h1']).toBe(500)
  })

  it('propagates resetAt across devices, wiping pre-reset items, logs, and tombstones while keeping inbox', () => {
    const local: AppState = {
      ...emptyState(),
      tombstones: { 'task:old-del': 300 },
      resetAt: 500,
    }
    const remote: AppState = {
      ...emptyState(),
      habits: [habit({ id: 'h-old', updatedAt: 200 })],
      tasks: [task({ id: 't-old', updatedAt: 400 }), task({ id: 't-post', title: 'بعد از ریست', updatedAt: 600 })],
      habitChecks: { 'h-old': { '1405-09-22': 200 } },
      habitEvents: { 'h-old': { '1405-09-22': [{ at: 200, delta: 1 }] } },
      tombstones: { 'task:very-old': 100 },
    }
    const m = mergeStates(local, remote)
    expect(m.resetAt).toBe(500)
    expect(m.tasks.map((t) => t.id)).toEqual(['t-post'])
    expect(m.habits).toEqual([])
    expect(m.habitChecks).toEqual({})
    expect(m.habitEvents).toEqual({})
    expect(m.tombstones).toEqual({})
    expect(m.lists.map((l) => l.id)).toEqual(['inbox'])
  })
})

describe('rootReducer v2 deletions & reset', () => {
  it('deletes tasks, lists, habits, and events from live arrays and writes tombstones', () => {
    let s = emptyState()
    s = rootReducer(s, { type: 'addList', name: 'کار', color: '#0090ff' })
    const listId = s.lists.find((l) => l.id !== 'inbox')!.id
    s = rootReducer(s, { type: 'addTask', listId, title: 'تسک' })
    const taskId = s.tasks[0].id
    s = rootReducer(s, { type: 'addHabit', name: 'ورزش', color: '#46a758', targetPerWeek: 3 })
    const habitId = s.habits[0].id
    s = rootReducer(s, { type: 'addEvent', title: 'تولد', date: '1385-06-22', repeatYear: true })
    const eventId = s.events[0].id

    s = rootReducer(s, { type: 'deleteTask', id: taskId })
    s = rootReducer(s, { type: 'deleteList', id: listId })
    s = rootReducer(s, { type: 'deleteHabit', id: habitId })
    s = rootReducer(s, { type: 'deleteEvent', id: eventId })

    expect(s.tasks).toEqual([])
    expect(s.lists.map((l) => l.id)).toEqual(['inbox'])
    expect(s.habits).toEqual([])
    expect(s.events).toEqual([])
    expect(Object.keys(s.tombstones).sort()).toEqual([
      `event:${eventId}`,
      `habit:${habitId}`,
      `list:${listId}`,
      `task:${taskId}`,
    ].sort())

    const reset = rootReducer({ ...s, resetAt: 9999999999999 }, { type: 'reset' })
    expect(reset.tombstones).toEqual({})
    expect(reset.resetAt).toBeGreaterThan(9999999999999)
    expect(reset.lists.map((l) => l.id)).toEqual(['inbox'])
  })
})

describe('normalizeAppState', () => {
  it('normalizes v2 state cleanly and relies on migrateAppState for legacy v1 occasions', () => {
    const { data } = migrateAppState({
      schemaVersion: 1,
      lists: [],
      tasks: [],
      habits: [],
      habitChecks: {},
      occasions: [{ id: 'e1', title: 'تولد', date: '1385-06-22', repeatYear: true, createdAt: 1, updatedAt: 1, deleted: false }],
      settings: { theme: 'dark', weekStart: 0, showCompletedToday: true },
    })
    const n = normalizeAppState(data)
    expect(n.schemaVersion).toBe(2)
    expect(n.events).toHaveLength(1)
    expect(n.events[0].id).toBe('e1')
    expect(n.lists[0].id).toBe('inbox')
    expect(n.tombstones).toEqual({})
    expect(n.resetAt).toBe(0)
    expect(n.settings.theme).toBe('dark')
  })

  it('fills missing collections and strips invalid tombstones on partial state', () => {
    const n = normalizeAppState({ lists: [], tasks: [], habits: [], habitChecks: {}, tombstones: { 'task:a': 100, 'task:bad': -5 } })
    expect(n.events).toEqual([])
    expect(n.habitEvents).toEqual({})
    expect(n.habitUndone).toEqual({})
    expect(n.tombstones).toEqual({ 'task:a': 100 })
    expect(n.resetAt).toBe(0)
  })
})

describe('sameData & rootReducer settings', () => {
  it('detects equal state regardless of task and tombstone key order and detects resetAt differences', () => {
    const base = emptyState()
    const a = withTasks([task({ id: 'a' }), task({ id: 'b' })], { tombstones: { 'task:1': 10, 'task:2': 20 }, resetAt: 5 }, base)
    const b = withTasks([task({ id: 'b' }), task({ id: 'a' })], { tombstones: { 'task:2': 20, 'task:1': 10 }, resetAt: 5 }, base)
    const c = withTasks([task({ id: 'a' }), task({ id: 'b' })], { tombstones: { 'task:1': 10, 'task:2': 20 }, resetAt: 9 }, base)
    expect(sameData(a, b)).toBe(true)
    expect(sameData(a, c)).toBe(false)
  })

  it('merges settings patch without dropping other fields', () => {
    const s = rootReducer(emptyState(), { type: 'setSettings', patch: { theme: 'dark' } })
    expect(s.settings).toMatchObject({ theme: 'dark', showCompletedToday: true })
  })
})
