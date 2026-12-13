// ─── ادغام دو نسخه‌ی state: « آخرین برنده » به تفکیک رکورد ──────────────────────
// هر رکورد با id شناخته می‌شود و updatedAt تعیین می‌کند کدام نسخه بماند.
// حذف نرم ( deleted ) هم یک تغییر است و مثل بقیه با updatedAt سنجیده می‌شود؛
// رکوردهای حذف‌شده نگه داشته می‌شوند تا دستگاه دیگر آن‌ها را دوباره زنده نکند.

import { defaultSettings, emptyState } from './types'
import type { AppState, Habit, HabitChecks, HabitEvents, List, Occasion, Settings, Task } from './types'

type Dated = { id: string; updatedAt: number }

/** ادغام دو لیست رکورد بر اساس id؛ تکراری‌ها هم پاک می‌شوند. در تساوی نسخه‌ی دور می‌ماند */
export function mergeRecords<T extends Dated>(a: readonly T[], b: readonly T[]): T[] {
  const byId = new Map<string, T>(a.map((r) => [r.id, r]))
  for (const r of b) {
    const cur = byId.get(r.id)
    if (!cur || r.updatedAt >= cur.updatedAt) byId.set(r.id, r)
  }
  return [...byId.values()]
}

/**
 * ادغام تیک‌های یک عادت. برای هر روز، « تیک » و « برداشتن تیک » با زمان‌شان مقایسه می‌شوند
 * و اتفاق دیرتر برنده است. روزی که فقط در یک نسخه هست همان می‌ماند.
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
    // بدون « برداشتن » یا تیک دیرتر → تیک؛ وگرنه برداشتن
    if (yes > no) checkedOut[day] = yes
    else if (no > 0) undoneOut[day] = no
  }
  return { checked: checkedOut, undone: undoneOut }
}

function mergeChecksMap(
  a: Record<string, HabitChecks> = {}, aUndone: Record<string, HabitChecks> = {},
  b: Record<string, HabitChecks> = {}, bUndone: Record<string, HabitChecks> = {},
): { checked: Record<string, HabitChecks>; undone: Record<string, HabitChecks> } {
  const checked: Record<string, HabitChecks> = {}
  const undone: Record<string, HabitChecks> = {}
  for (const id of new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(aUndone), ...Object.keys(bUndone)])) {
    const m = mergeHabitChecks(a[id], aUndone[id], b[id], bUndone[id])
    checked[id] = m.checked
    undone[id] = m.undone
  }
  return { checked, undone }
}

/** تنظیمات دستگاه‌محورند ( مثل تم )؛ نسخه‌ی محلی نگه داشته می‌شود */
function mergeSettings(local: Settings): Settings {
  return { ...defaultSettings(), ...local }
}

/**
 * اجتماع رویدادهای ضربه‌ها: هر رویداد با « لحظه + دلتا » یکتاست و در هر دو نسخه که باشد
 * فقط یک بار می‌آید. جمع رویدادها شمارش درست روز را می‌دهد، حتی وقتی دو دستگاه آفلاین
 * هم‌زمان ضربه زده باشند.
 */
export function mergeEvents(a: HabitEvents[string] = [], b: HabitEvents[string] = []): HabitEvents[string] {
  const seen = new Set<string>()
  const out: HabitEvents[string] = []
  for (const e of [...a, ...b]) {
    const key = `${e.at}:${e.delta}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(e)
  }
  return out.sort((x, y) => x.at - y.at)
}

function mergeEventsMap(a: Record<string, HabitEvents> = {}, b: Record<string, HabitEvents> = {}): Record<string, HabitEvents> {
  const out: Record<string, HabitEvents> = {}
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const ha = a[id] ?? {}
    const hb = b[id] ?? {}
    const merged: HabitEvents = {}
    for (const day of new Set([...Object.keys(ha), ...Object.keys(hb)])) merged[day] = mergeEvents(ha[day], hb[day])
    out[id] = merged
  }
  return out
}

export function mergeStates(local: AppState, remote: AppState): AppState {
  const checks = mergeChecksMap(local.habitChecks, local.habitUndone, remote.habitChecks, remote.habitUndone)
  return {
    schemaVersion: 1,
    lists: mergeRecords<List>(local.lists, remote.lists),
    tasks: mergeRecords<Task>(local.tasks, remote.tasks),
    habits: mergeRecords<Habit>(local.habits, remote.habits),
    habitChecks: checks.checked,
    habitUndone: checks.undone,
    habitEvents: mergeEventsMap(local.habitEvents, remote.habitEvents),
    occasions: mergeRecords<Occasion>(local.occasions, remote.occasions),
    settings: mergeSettings(local.settings),
  }
}

/** دو state داده‌ی یکسان دارند؟ مستقل از ترتیب رکوردها و کلیدها */
export function sameData(a: AppState, b: AppState): boolean {
  const sortRec = <T extends { id: string }>(arr: T[]) => [...arr].sort((x, y) => x.id.localeCompare(y.id))
  const sortChecks = (c: HabitChecks = {}) => Object.fromEntries(Object.keys(c).sort().map((k) => [k, c[k]]))
  const sortMap = (m: Record<string, HabitChecks> = {}) =>
    JSON.stringify(Object.fromEntries(Object.keys(m).sort().map((k) => [k, sortChecks(m[k])])))
  // رویدادها: کلیدِ یکتای هر رویداد ( لحظه + دلتا )، مرتب‌شده
  const sortEvents = (m: Record<string, HabitEvents> = {}) => {
    const byId = Object.keys(m).sort().map((id) => {
      const byDay = Object.keys(m[id]).sort().map((day) => [day, m[id][day].map((e) => `${e.at}:${e.delta}`).sort()])
      return [id, Object.fromEntries(byDay)]
    })
    return JSON.stringify(Object.fromEntries(byId))
  }
  const canon = (s: AppState) =>
    JSON.stringify([sortRec(s.lists), sortRec(s.tasks), sortRec(s.habits), sortMap(s.habitChecks), sortMap(s.habitUndone), sortEvents(s.habitEvents), sortRec(s.occasions)])
  return canon(a) === canon(b)
}

/** اعتبارسنجی ساده‌ی داده‌ی دریافتی قبل از استفاده */
export function looksLikeState(x: unknown): x is AppState {
  if (!x || typeof x !== 'object') return false
  const s = x as Partial<AppState>
  return Array.isArray(s.lists) && Array.isArray(s.tasks) && Array.isArray(s.habits) && typeof s.habitChecks === 'object' && s.habitChecks !== null
}

/** ساختار کامل از داده‌ی ناقص ( نسخه‌های قدیمی‌تر برنامه ) */
export function normalize(raw: unknown): AppState {
  const base = emptyState()
  if (!looksLikeState(raw)) return base
  return {
    ...base,
    ...raw,
    settings: { ...base.settings, ...raw.settings },
    lists: raw.lists.length ? raw.lists : base.lists,
    habitUndone: raw.habitUndone ?? {},
    habitEvents: raw.habitEvents ?? {},
    occasions: Array.isArray(raw.occasions) ? raw.occasions : [],
  }
}
