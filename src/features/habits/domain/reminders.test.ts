import { describe, expect, it } from 'vitest'
import { selectHabitReminders } from './habitSlice'
import type { Habit, HabitsState } from './types'

// یکشنبه ۲۲ آذر ۱۴۰۵ = ۱۳ دسامبر ۲۰۲۶
const day = '1405-09-22'
const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m, 0, 0)

function habit(p: Partial<Habit>): Habit {
  return { id: 'h', name: 'H', color: '#000', targetPerWeek: 7, archived: false, createdAt: 0, updatedAt: 0, deleted: false, ...p }
}

function state(p: Partial<HabitsState> = {}): HabitsState {
  return { habits: [], habitChecks: {}, habitEvents: {}, habitUndone: {}, ...p }
}

describe('selectHabitReminders', () => {
  it('returns nothing when no habit has a due reminder', () => {
    expect(selectHabitReminders(state(), at(10))).toEqual([])
  })

  it('fires a habit reminder unless checked today', () => {
    const s = state({ habits: [habit({ reminderTime: '10:00' })] })
    expect(selectHabitReminders(s, at(10)).map((d) => d.key)).toEqual([`habit:h:${day}`])
    const checked = state({ habits: [habit({ reminderTime: '10:00' })], habitChecks: { h: { [day]: 1 } } })
    expect(selectHabitReminders(checked, at(10))).toEqual([])
  })
})
