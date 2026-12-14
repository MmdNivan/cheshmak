// ─── ادغام و اعتبارسنجی AppState ریشه ─────────────────────────────────────────
// نسخه‌ی ۲: آرایه‌ها فقط رکوردهای زنده را نگه می‌دارند؛ حذف‌ها در tombstones
// و زمان «پاک کردن همه‌چیز» در resetAt نگهداری می‌شود.

import { CURRENT_SCHEMA_VERSION, finalizeTombstones, mergeTombstones } from '../../core/sync'
import { mergeEventsSlice } from '../../features/events/domain'
import { mergeHabitsSlice, type Habit, type HabitChecks, type HabitEvents } from '../../features/habits/domain'
import { defaultInboxList, mergeTasksSlice, type List, type Task } from '../../features/tasks/domain'
import { defaultSettings, type AppState } from './types'

export { mergeEvents, mergeHabitChecks } from '../../features/habits/domain'
export { mergeRecords } from '../../core/sync'

/** تنظیمات دستگاه‌محورند ( مثل تم )؛ نسخه‌ی محلی نگه داشته می‌شود */
function mergeSettings(local: AppState['settings']): AppState['settings'] {
  return { ...defaultSettings(), ...local }
}

export function mergeStates(local: AppState, remote: AppState): AppState {
  const resetAt = Math.max(local.resetAt ?? 0, remote.resetAt ?? 0)
  const tombstones = mergeTombstones(local.tombstones, remote.tombstones)

  const tasksRes = mergeTasksSlice(local, remote, { tombstones, resetAt })
  const habitsRes = mergeHabitsSlice(local, remote, { tombstones, resetAt })
  const eventsRes = mergeEventsSlice(local, remote, { tombstones, resetAt })

  const revived = new Set([
    ...tasksRes.revivedKeys,
    ...habitsRes.revivedKeys,
    ...eventsRes.revivedKeys,
  ])

  // اگر فقط یکی از دو طرف inbox داشت، در merge زنده می‌ماند؛ اگر هیچ‌کدام نداشتند اضافه می‌شود
  const lists = tasksRes.state.lists.some((l) => l.id === 'inbox')
    ? tasksRes.state.lists
    : [defaultInboxList(), ...tasksRes.state.lists]

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    lists,
    tasks: tasksRes.state.tasks,
    habits: habitsRes.state.habits,
    habitChecks: habitsRes.state.habitChecks,
    habitUndone: habitsRes.state.habitUndone,
    habitEvents: habitsRes.state.habitEvents,
    events: eventsRes.state.events,
    tombstones: finalizeTombstones(tombstones, resetAt, revived),
    resetAt,
    settings: mergeSettings(local.settings),
  }
}

/** دو state داده‌ی یکسان دارند؟ مستقل از ترتیب رکوردها و کلیدها */
export function sameData(a: AppState, b: AppState): boolean {
  if ((a.resetAt ?? 0) !== (b.resetAt ?? 0)) return false
  const sortRec = <T extends { id: string }>(arr: T[]) => [...arr].sort((x, y) => x.id.localeCompare(y.id))
  const sortChecks = (c: HabitChecks = {}) => Object.fromEntries(Object.keys(c).sort().map((k) => [k, c[k]]))
  const sortMap = (m: Record<string, HabitChecks> = {}) =>
    JSON.stringify(Object.fromEntries(Object.keys(m).sort().map((k) => [k, sortChecks(m[k])])))
  const sortTombstones = (t: Record<string, number> = {}) => {
    const entries = Object.keys(t)
      .filter((k) => typeof t[k] === 'number' && t[k] > 0)
      .sort()
      .map((k) => [k, t[k]])
    return JSON.stringify(Object.fromEntries(entries))
  }
  const sortEvents = (m: Record<string, HabitEvents> = {}) => {
    const byId = Object.keys(m)
      .filter((id) => Object.keys(m[id]).length > 0)
      .sort()
      .map((id) => {
        const byDay = Object.keys(m[id])
          .filter((day) => m[id][day].length > 0)
          .sort()
          .map((day) => [day, m[id][day].map((e) => `${e.at}:${e.delta}`).sort()])
        return [id, Object.fromEntries(byDay)]
      })
    return JSON.stringify(Object.fromEntries(byId))
  }
  const canon = (s: AppState) =>
    JSON.stringify([
      sortRec(s.lists),
      sortRec(s.tasks),
      sortRec(s.habits),
      sortMap(s.habitChecks),
      sortMap(s.habitUndone),
      sortEvents(s.habitEvents),
      sortRec(s.events),
      sortTombstones(s.tombstones),
    ])
  return canon(a) === canon(b)
}

/** پاک‌سازی کلیدهای خالی یا نامعتبر از tombstones */
function cleanTombstones(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v
  }
  return out
}

/** ساختار کامل از داده‌ی مایگریت‌شده‌ی نسخه‌ی ۲ */
export function normalizeAppState(raw: Record<string, unknown>): AppState {
  const rawLists = Array.isArray(raw.lists) ? (raw.lists as List[]) : []
  const resetAt =
    typeof raw.resetAt === 'number' && Number.isFinite(raw.resetAt) && raw.resetAt > 0
      ? raw.resetAt
      : 0

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : CURRENT_SCHEMA_VERSION,
    lists: rawLists.length ? rawLists : [defaultInboxList()],
    tasks: Array.isArray(raw.tasks) ? (raw.tasks as Task[]) : [],
    habits: Array.isArray(raw.habits) ? (raw.habits as Habit[]) : [],
    habitChecks: (raw.habitChecks && typeof raw.habitChecks === 'object' ? raw.habitChecks : {}) as Record<string, HabitChecks>,
    habitEvents: (raw.habitEvents && typeof raw.habitEvents === 'object' ? raw.habitEvents : {}) as Record<string, HabitEvents>,
    habitUndone: (raw.habitUndone && typeof raw.habitUndone === 'object' ? raw.habitUndone : {}) as Record<string, HabitChecks>,
    events: Array.isArray(raw.events) ? (raw.events as AppState['events']) : [],
    tombstones: cleanTombstones(raw.tombstones),
    resetAt,
    settings: { ...defaultSettings(), ...(raw.settings && typeof raw.settings === 'object' ? (raw.settings as Partial<AppState['settings']>) : {}) },
  }
}
