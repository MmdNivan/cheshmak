// ─── ادغام و اعتبارسنجی AppState ریشه ─────────────────────────────────────────
// نام فیچر در کد « events » است؛ هنگام خواندن، کلید قدیمی « occasions » هم پذیرفته
// می‌شود و هنگام سریالایزشن در نسخه‌ی ۱ کلید « occasions » هم برای سازگاری با
// نسخه‌های قدیمی‌تر نوشته می‌شود تا داده‌ی هیچ دستگاهی گم نشود.

import { CURRENT_SCHEMA_VERSION } from '../../core/sync'
import { mergeEventsSlice, type AppEvent } from '../../features/events/domain'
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
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ...mergeTasksSlice(local, remote),
    ...mergeHabitsSlice(local, remote),
    ...mergeEventsSlice(local, remote),
    settings: mergeSettings(local.settings),
  }
}

/** دو state داده‌ی یکسان دارند؟ مستقل از ترتیب رکوردها و کلیدها */
export function sameData(a: AppState, b: AppState): boolean {
  const sortRec = <T extends { id: string }>(arr: T[]) => [...arr].sort((x, y) => x.id.localeCompare(y.id))
  const sortChecks = (c: HabitChecks = {}) => Object.fromEntries(Object.keys(c).sort().map((k) => [k, c[k]]))
  const sortMap = (m: Record<string, HabitChecks> = {}) =>
    JSON.stringify(Object.fromEntries(Object.keys(m).sort().map((k) => [k, sortChecks(m[k])])))
  const sortEvents = (m: Record<string, HabitEvents> = {}) => {
    const byId = Object.keys(m).sort().map((id) => {
      const byDay = Object.keys(m[id]).sort().map((day) => [day, m[id][day].map((e) => `${e.at}:${e.delta}`).sort()])
      return [id, Object.fromEntries(byDay)]
    })
    return JSON.stringify(Object.fromEntries(byId))
  }
  const canon = (s: AppState) =>
    JSON.stringify([sortRec(s.lists), sortRec(s.tasks), sortRec(s.habits), sortMap(s.habitChecks), sortMap(s.habitUndone), sortEvents(s.habitEvents), sortRec(s.events)])
  return canon(a) === canon(b)
}

/** ساختار کامل از داده‌ی ناقص ( نسخه‌های قدیمی‌تر یا داده‌ی تازه مایگریت‌شده ) */
export function normalizeAppState(raw: Record<string, unknown>): AppState {
  const rawLists = Array.isArray(raw.lists) ? (raw.lists as List[]) : []
  const rawEvents = Array.isArray(raw.events)
    ? (raw.events as AppEvent[])
    : Array.isArray(raw.occasions)
      ? (raw.occasions as AppEvent[])
      : []

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : CURRENT_SCHEMA_VERSION,
    lists: rawLists.length ? rawLists : [defaultInboxList()],
    tasks: Array.isArray(raw.tasks) ? (raw.tasks as Task[]) : [],
    habits: Array.isArray(raw.habits) ? (raw.habits as Habit[]) : [],
    habitChecks: (raw.habitChecks && typeof raw.habitChecks === 'object' ? raw.habitChecks : {}) as Record<string, HabitChecks>,
    habitEvents: (raw.habitEvents && typeof raw.habitEvents === 'object' ? raw.habitEvents : {}) as Record<string, HabitEvents>,
    habitUndone: (raw.habitUndone && typeof raw.habitUndone === 'object' ? raw.habitUndone : {}) as Record<string, HabitChecks>,
    events: rawEvents,
    settings: { ...defaultSettings(), ...(raw.settings && typeof raw.settings === 'object' ? (raw.settings as Partial<AppState['settings']>) : {}) },
  }
}

/** سریالایز state برای ذخیره روی دیسک و گیت‌هاب ( بدون تکرار کلید؛ سازگار با نسخه‌ی ۱ ) */
export function serializeAppState(state: AppState): Omit<AppState, 'events'> & { occasions: AppEvent[] } {
  const { events, ...rest } = state
  return {
    ...rest,
    occasions: events,
  }
}
