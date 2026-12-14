import { describe, expect, it } from 'vitest'
import { mergeStates, normalizeAppState, sameData, serializeAppState } from './mergeStates'
import { emptyState, rootReducer } from './rootReducer'
import type { AppState } from './types'

const at = 1_000

function task(p: Partial<AppState['tasks'][number]> = {}) {
  return { id: 't', title: 'T', listId: 'inbox', priority: 0 as const, done: false, subtasks: [], createdAt: at, updatedAt: at, deleted: false, ...p }
}

function withTasks(tasks: AppState['tasks'], extra: Partial<AppState> = {}): AppState {
  return { ...emptyState(), tasks, ...extra }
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

describe('normalizeAppState', () => {
  it('reads legacy occasions key into events seamlessly', () => {
    const legacy = {
      schemaVersion: 1,
      lists: [],
      tasks: [],
      habits: [],
      habitChecks: {},
      occasions: [{ id: 'e1', title: 'تولد', date: '1385-06-22', repeatYear: true, createdAt: 1, updatedAt: 1, deleted: false }],
      settings: { theme: 'dark', weekStart: 0, showCompletedToday: true },
    }
    const n = normalizeAppState(legacy)
    expect(n.events).toHaveLength(1)
    expect(n.events[0].id).toBe('e1')
    expect(n.lists[0].id).toBe('inbox')
    expect(n.habitUndone).toEqual({})
    expect(n.settings.theme).toBe('dark')
  })

  it('fills missing collections on partial state', () => {
    const n = normalizeAppState({ lists: [], tasks: [], habits: [], habitChecks: {} })
    expect(n.events).toEqual([])
    expect(n.habitEvents).toEqual({})
    expect(n.habitUndone).toEqual({})
  })

  it('serializes events under occasions without duplicating the array', () => {
    const s = normalizeAppState({
      schemaVersion: 1,
      lists: [],
      tasks: [],
      habits: [],
      habitChecks: {},
      occasions: [{ id: 'e1', title: 'تولد', date: '1385-06-22', repeatYear: true, createdAt: 1, updatedAt: 1, deleted: false }],
    })
    const raw = serializeAppState(s)
    expect('events' in raw).toBe(false)
    expect(raw.occasions).toHaveLength(1)
    expect(normalizeAppState(raw).events).toEqual(s.events)
  })
})

describe('sameData & rootReducer settings', () => {
  it('detects equal state regardless of task order', () => {
    const a = withTasks([task({ id: 'a' }), task({ id: 'b' })])
    const b = withTasks([task({ id: 'b' }), task({ id: 'a' })])
    expect(sameData(a, b)).toBe(true)
  })

  it('merges settings patch without dropping other fields', () => {
    const s = rootReducer(emptyState(), { type: 'setSettings', patch: { theme: 'dark' } })
    expect(s.settings).toMatchObject({ theme: 'dark', showCompletedToday: true })
  })
})
