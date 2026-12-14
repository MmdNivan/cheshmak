import { describe, expect, it } from 'vitest'
import { habitsReducer, mergeHabitChecks } from './habitSlice'
import { initialHabitsState, type HabitsState } from './types'

const base: HabitsState = initialHabitsState()
const today = '1405-09-22'

describe('habitsReducer', () => {
  it('keeps reminder time and weekday schedule when adding', () => {
    const s1 = habitsReducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, reminderTime: '08:30' })
    expect(s1.habits[0]).toMatchObject({ name: 'آب', reminderTime: '08:30' })

    const s2 = habitsReducer(base, { type: 'addHabit', name: 'ورزش', color: '#0090ff', targetPerWeek: 3, weekdays: [2, 4, 6] })
    expect(s2.habits[0]).toMatchObject({ weekdays: [2, 4, 6], targetPerWeek: 3 })
  })

  it('edits and can clear the reminder time', () => {
    let s = habitsReducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, reminderTime: '08:30' })
    const id = s.habits[0].id
    s = habitsReducer(s, { type: 'updateHabit', id, patch: { targetPerWeek: 5 } })
    expect(s.habits[0]).toMatchObject({ targetPerWeek: 5, reminderTime: '08:30' })
    s = habitsReducer(s, { type: 'updateHabit', id, patch: { reminderTime: undefined } })
    expect(s.habits[0].reminderTime).toBeUndefined()
  })

  it('toggles a check, records un-checks, and keeps checks on soft delete', () => {
    let s = habitsReducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7 })
    const id = s.habits[0].id
    s = habitsReducer(s, { type: 'toggleHabit', id, day: today })
    expect(s.habitChecks[id][today]).toBeGreaterThan(0)
    expect(s.habitUndone[id]?.[today]).toBeUndefined()

    s = habitsReducer(s, { type: 'toggleHabit', id, day: today })
    expect(s.habitChecks[id][today]).toBeUndefined()
    expect(s.habitUndone[id][today]).toBeGreaterThan(0)

    s = habitsReducer(s, { type: 'toggleHabit', id, day: today })
    expect(s.habitUndone[id][today]).toBeUndefined()

    s = habitsReducer(s, { type: 'deleteHabit', id })
    expect(s.habits[0].deleted).toBe(true)
    expect(s.habitChecks[id]).toBeDefined()
  })

  it('a per-day habit stops taking strokes at its daily target', () => {
    let s = habitsReducer(base, { type: 'addHabit', name: 'آب', color: '#0090ff', targetPerWeek: 7, perDay: 3 })
    const id = s.habits[0].id
    for (let i = 0; i < 5; i++) s = habitsReducer(s, { type: 'logHabit', id, day: today, delta: 1 })
    expect(s.habitEvents[id][today]).toHaveLength(3)
    for (let i = 0; i < 5; i++) s = habitsReducer(s, { type: 'logHabit', id, day: today, delta: -1 })
    expect(s.habitEvents[id][today]).toHaveLength(6)
    expect(s.habitEvents[id][today].reduce((n, e) => n + e.delta, 0)).toBe(0)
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
})
