// ─── اسلایس reducer، merge و یادآورهای فیچر عادت‌ها ───────────────────────────

import { now } from '../../../core/clock'
import { isoFromDate, localTime } from '../../../core/jalali'
import type { ReminderItem } from '../../../core/ports/notifications'
import {
  mergeLiveRecords,
  tombstoneKey,
  type TombstoneMap,
} from '../../../core/sync'
import { addEvent, dailyTarget, isScheduled, todayCount } from './habitCore'
import { isChecked } from './streaks'
import { makeHabit, type Habit, type HabitChecks, type HabitEvents, type HabitsAction, type HabitsState } from './types'

export interface SliceMergeOptions {
  tombstones?: Readonly<TombstoneMap>
  resetAt?: number
}

export interface SliceChange<TState> {
  state: TState
  tombstones?: TombstoneMap
}

const touch = <T extends { updatedAt: number }>(x: T): T => ({ ...x, updatedAt: now() })

function withoutKey<T>(map: Record<string, T>, key: string): Record<string, T> {
  if (!(key in map)) return map
  const next = { ...map }
  delete next[key]
  return next
}

export function habitsReducer(
  state: HabitsState,
  a: HabitsAction,
  tombstones?: Readonly<TombstoneMap>,
): SliceChange<HabitsState> {
  switch (a.type) {
    case 'addHabit': {
      const name = a.name.trim()
      if (!name) return { state }
      return {
        state: {
          ...state,
          habits: [makeHabit({
            name, color: a.color, targetPerWeek: a.targetPerWeek, reminderTime: a.reminderTime,
            perDay: a.perDay, startDate: a.startDate, endDate: a.endDate, weekdays: a.weekdays,
          }), ...state.habits],
        },
      }
    }
    case 'updateHabit':
      return { state: { ...state, habits: state.habits.map((h) => (h.id === a.id ? touch({ ...h, ...a.patch }) : h)) } }
    case 'deleteHabit': {
      if (!state.habits.some((h) => h.id === a.id)) return { state }
      return {
        state: {
          habits: state.habits.filter((h) => h.id !== a.id),
          habitChecks: withoutKey(state.habitChecks, a.id),
          habitUndone: withoutKey(state.habitUndone, a.id),
          habitEvents: withoutKey(state.habitEvents, a.id),
        },
        tombstones: { [tombstoneKey('habit', a.id)]: now() },
      }
    }
    case 'toggleHabit': {
      const deletedAt = tombstones?.[tombstoneKey('habit', a.id)] ?? 0
      const ts = Math.max(now(), deletedAt + 1)
      const prev: HabitChecks = state.habitChecks[a.id] ?? {}
      const undone: HabitChecks = state.habitUndone[a.id] ?? {}
      const next: HabitChecks = { ...prev }
      const nextUndone: HabitChecks = { ...undone }
      if (isChecked(prev, a.day)) {
        delete next[a.day]
        nextUndone[a.day] = ts
      } else {
        next[a.day] = ts
        delete nextUndone[a.day]
      }
      return {
        state: {
          ...state,
          habitChecks: { ...state.habitChecks, [a.id]: next },
          habitUndone: { ...state.habitUndone, [a.id]: nextUndone },
        },
      }
    }
    case 'logHabit': {
      const habit = state.habits.find((h) => h.id === a.id)
      if (!habit) return { state }
      const deletedAt = tombstones?.[tombstoneKey('habit', a.id)] ?? 0
      const ts = Math.max(now(), deletedAt + 1)
      const prev: HabitEvents = state.habitEvents[a.id] ?? {}
      const next: HabitEvents = { ...prev }
      next[a.day] = addEvent(next[a.day], ts, a.delta, dailyTarget(habit))
      return { state: { ...state, habitEvents: { ...state.habitEvents, [a.id]: next } } }
    }
  }
}

/**
 * ادغام تیک‌های یک عادت. برای هر روز، « تیک » و « برداشتن تیک » با زمان‌شان مقایسه می‌شوند
 * و اتفاق دیرتر برنده است.
 */
export function mergeHabitChecks(
  checked: HabitChecks = {}, undone: HabitChecks = {},
  rChecked: HabitChecks = {}, rUndone: HabitChecks = {},
): { checked: HabitChecks; undone: HabitChecks } {
  const checkedOut: HabitChecks = {}
  const undoneOut: HabitChecks = {}
  for (const day of new Set([...Object.keys(checked), ...Object.keys(rChecked), ...Object.keys(undone), ...Object.keys(rUndone)])) {
    const yes = Math.max(checked[day] ?? 0, rChecked[day] ?? 0)
    const no = Math.max(undone[day] ?? 0, rUndone[day] ?? 0)
    if (yes > no) checkedOut[day] = yes
    else if (no > 0) undoneOut[day] = no
  }
  return { checked: checkedOut, undone: undoneOut }
}

/** اجتماع رویدادهای ضربه‌ها: هر رویداد با « لحظه + دلتا » یکتاست؛ رویدادهای <= resetAt حذف می‌شوند */
export function mergeEvents(
  a: HabitEvents[string] = [],
  b: HabitEvents[string] = [],
  resetAt = 0,
): HabitEvents[string] {
  const seen = new Set<string>()
  const out: HabitEvents[string] = []
  for (const e of [...a, ...b]) {
    if (resetAt > 0 && e.at <= resetAt) continue
    const key = `${e.at}:${e.delta}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(e)
  }
  return out.sort((x, y) => x.at - y.at)
}

export function mergeHabitsSlice(
  local: HabitsState,
  remote: HabitsState,
  options: SliceMergeOptions = {},
): { state: HabitsState; revivedKeys: string[] } {
  const resetAt = options.resetAt ?? 0
  const mergedHabits = mergeLiveRecords<Habit>(local.habits, remote.habits, {
    type: 'habit',
    tombstones: options.tombstones,
    resetAt,
  })
  const aliveIds = new Set(mergedHabits.records.map((h) => h.id))

  const habitChecks: Record<string, HabitChecks> = {}
  const habitUndone: Record<string, HabitChecks> = {}
  for (const id of new Set([
    ...Object.keys(local.habitChecks), ...Object.keys(remote.habitChecks),
    ...Object.keys(local.habitUndone), ...Object.keys(remote.habitUndone),
  ])) {
    const m = mergeHabitChecks(local.habitChecks[id], local.habitUndone[id], remote.habitChecks[id], remote.habitUndone[id])
    if (aliveIds.has(id)) {
      habitChecks[id] = m.checked
      habitUndone[id] = m.undone
    } else if (resetAt > 0 && Object.values(m.undone).some((ts) => ts > resetAt)) {
      // نگه‌داشتن برچسب حذفِ پس از reset فقط برای جلوگیری از زنده‌شدن تیک آفلاین؛ بدون نگه‌داشتن تیک‌های قدیمی
      habitUndone[id] = Object.fromEntries(Object.entries(m.undone).filter(([, ts]) => ts > resetAt))
    }
  }

  // فقط رویدادهای عادت‌های زنده نگه داشته می‌شوند تا حجم state بی‌جهت رشد نکند
  const habitEvents: Record<string, HabitEvents> = {}
  for (const id of aliveIds) {
    const ha = local.habitEvents[id] ?? {}
    const hb = remote.habitEvents[id] ?? {}
    const merged: HabitEvents = {}
    for (const day of new Set([...Object.keys(ha), ...Object.keys(hb)])) {
      const evs = mergeEvents(ha[day], hb[day], resetAt)
      if (evs.length > 0) merged[day] = evs
    }
    if (Object.keys(merged).length > 0) habitEvents[id] = merged
  }

  return {
    state: {
      habits: mergedHabits.records,
      habitChecks,
      habitUndone,
      habitEvents,
    },
    revivedKeys: mergedHabits.revivedKeys,
  }
}

const SOON_MS = 60_000

/** یادآورهای عادت‌های فعال امروز که هنوز به هدف روزانه نرسیده‌اند */
export function selectHabitReminders(state: HabitsState, nowDate: Date = new Date()): ReminderItem[] {
  const today = isoFromDate(nowDate)
  const nowMs = nowDate.getTime()
  const out: ReminderItem[] = []

  for (const h of state.habits) {
    if (h.deleted || h.archived || !h.reminderTime) continue
    if (h.startDate && today < h.startDate) continue
    if (h.endDate && today > h.endDate) continue
    if (!isScheduled(h, today)) continue
    const count = todayCount(h, state.habitChecks[h.id], state.habitEvents[h.id], today)
    if (count >= dailyTarget(h)) continue
    const at = localTime(today, h.reminderTime).getTime()
    if (at <= nowMs + SOON_MS) {
      out.push({ key: `habit:${h.id}:${today}`, title: h.name, body: 'امروز این عادت را انجام دادی؟', at })
    }
  }
  return out
}
