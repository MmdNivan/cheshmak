import { describe, expect, it } from 'vitest'
import { habitsReducer, mergeEvents, mergeHabitChecks, mergeHabitsSlice } from './habitSlice'
import { initialHabitsState, type Habit, type HabitsState } from './types'

const base: HabitsState = initialHabitsState()
const today = '1405-09-22'

describe('habitsReducer', () => {
  it('keeps reminder time and weekday schedule when adding', () => {
    const s1 = habitsReducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, reminderTime: '08:30' }).state
    expect(s1.habits[0]).toMatchObject({ name: 'آب', reminderTime: '08:30' })

    const s2 = habitsReducer(base, { type: 'addHabit', name: 'ورزش', color: '#0090ff', targetPerWeek: 3, weekdays: [2, 4, 6] }).state
    expect(s2.habits[0]).toMatchObject({ weekdays: [2, 4, 6], targetPerWeek: 3 })
  })

  it('edits and can clear the reminder time', () => {
    let s = habitsReducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, reminderTime: '08:30' }).state
    const id = s.habits[0].id
    s = habitsReducer(s, { type: 'updateHabit', id, patch: { targetPerWeek: 5 } }).state
    expect(s.habits[0]).toMatchObject({ targetPerWeek: 5, reminderTime: '08:30' })
    s = habitsReducer(s, { type: 'updateHabit', id, patch: { reminderTime: undefined } }).state
    expect(s.habits[0].reminderTime).toBeUndefined()
  })

  it('toggles a check, records un-checks, and hard-deletes habit with tombstone and log cleanup', () => {
    let s = habitsReducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7 }).state
    const id = s.habits[0].id
    s = habitsReducer(s, { type: 'toggleHabit', id, day: today }).state
    expect(s.habitChecks[id][today]).toBeGreaterThan(0)
    expect(s.habitUndone[id]?.[today]).toBeUndefined()

    s = habitsReducer(s, { type: 'toggleHabit', id, day: today }).state
    expect(s.habitChecks[id][today]).toBeUndefined()
    expect(s.habitUndone[id][today]).toBeGreaterThan(0)

    s = habitsReducer(s, { type: 'toggleHabit', id, day: today }).state
    expect(s.habitUndone[id][today]).toBeUndefined()

    const deleted = habitsReducer(s, { type: 'deleteHabit', id })
    expect(deleted.state.habits).toHaveLength(0)
    expect(deleted.state.habitChecks[id]).toBeUndefined()
    expect(deleted.state.habitUndone[id]).toBeUndefined()
    expect(deleted.tombstones?.[`habit:${id}`]).toBeGreaterThan(0)
  })

  it('a per-day habit stops taking strokes at its daily target', () => {
    let s = habitsReducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, perDay: 3 }).state
    const id = s.habits[0].id
    for (let i = 0; i < 5; i++) s = habitsReducer(s, { type: 'logHabit', id, day: today, delta: 1 }).state
    expect(s.habitEvents[id][today]).toHaveLength(3)
    for (let i = 0; i < 5; i++) s = habitsReducer(s, { type: 'logHabit', id, day: today, delta: -1 }).state
    expect(s.habitEvents[id][today]).toHaveLength(6)
    expect(s.habitEvents[id][today].reduce((n, e) => n + e.delta, 0)).toBe(0)
  })
})

describe('mergeHabitChecks & mergeEvents', () => {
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

  it('a check only on one side is kept and newer check wins', () => {
    expect(mergeHabitChecks({ d: 100 }, {}, {}, {}).checked.d).toBe(100)
    expect(mergeHabitChecks({}, {}, { d: 100 }, {}).checked.d).toBe(100)
    expect(mergeHabitChecks({ d: 100 }, {}, { d: 300 }, {}).checked.d).toBe(300)
  })

  it('handles days independently', () => {
    const r = mergeHabitChecks({ a: 100, b: 100 }, { c: 100 }, { a: 50 }, { b: 500, c: 50 })
    expect(r.checked).toEqual({ a: 100 })
    expect(r.undone).toEqual({ b: 500, c: 100 })
  })

  it('mergeEvents filters out entries at or before resetAt', () => {
    const evs = mergeEvents(
      [{ at: 100, delta: 1 }, { at: 250, delta: 1 }],
      [{ at: 150, delta: 1 }, { at: 300, delta: -1 }],
      200,
    )
    expect(evs).toEqual([{ at: 250, delta: 1 }, { at: 300, delta: -1 }])
  })
})

describe('mergeHabitsSlice', () => {
  const mkHabit = (p: Partial<Habit>): Habit => ({
    id: 'h1', name: 'آب', color: '#000', targetPerWeek: 7, archived: false, createdAt: 1, updatedAt: 100, ...p,
  })

  it('prunes checks, undone, and events of finalized deleted habits', () => {
    const local: HabitsState = { habits: [], habitChecks: {}, habitUndone: {}, habitEvents: {} }
    const remote: HabitsState = {
      habits: [mkHabit({ id: 'dead', updatedAt: 100 }), mkHabit({ id: 'alive', updatedAt: 100 })],
      habitChecks: { dead: { [today]: 100 }, alive: { [today]: 100 } },
      habitUndone: { dead: { [today]: 90 } },
      habitEvents: { dead: { [today]: [{ at: 100, delta: 1 }] }, alive: { [today]: [{ at: 100, delta: 1 }] } },
    }
    const res = mergeHabitsSlice(local, remote, { tombstones: { 'habit:dead': 200 } })
    expect(res.state.habits.map((h) => h.id)).toEqual(['alive'])
    expect(res.state.habitChecks.dead).toBeUndefined()
    expect(res.state.habitUndone.dead).toBeUndefined()
    expect(res.state.habitEvents.dead).toBeUndefined()
    expect(res.state.habitChecks.alive[today]).toBe(100)
    expect(res.state.habitEvents.alive[today]).toHaveLength(1)
  })

  it('revives a habit edited after tombstone and keeps its logs', () => {
    const local: HabitsState = { habits: [], habitChecks: {}, habitUndone: {}, habitEvents: {} }
    const remote: HabitsState = {
      habits: [mkHabit({ id: 'h1', updatedAt: 300 })],
      habitChecks: { h1: { [today]: 300 } },
      habitUndone: {},
      habitEvents: { h1: { [today]: [{ at: 300, delta: 1 }] } },
    }
    const res = mergeHabitsSlice(local, remote, { tombstones: { 'habit:h1': 200 } })
    expect(res.revivedKeys).toEqual(['habit:h1'])
    expect(res.state.habits.map((h) => h.id)).toEqual(['h1'])
    expect(res.state.habitChecks.h1[today]).toBe(300)
  })
})
