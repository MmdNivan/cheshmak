import { fc, test } from '@fast-check/vitest'
import { expect } from 'vitest'
import { mergeEventsSlice } from '../../features/events/domain'
import { mergeHabitsSlice } from '../../features/habits/domain'
import { mergeTasksSlice } from '../../features/tasks/domain'
import { CURRENT_SCHEMA_VERSION, finalizeTombstones, mergeTombstones, tombstoneKey } from '../../core/sync'
import { mergeStates, sameData } from './mergeStates'
import type { AppState } from './types'

const POOL_TASK_IDS = ['t1', 't2', 't3', 't4'] as const
const POOL_LIST_IDS = ['inbox', 'l1', 'l2'] as const
const POOL_HABIT_IDS = ['h1', 'h2', 'h3'] as const
const POOL_EVENT_IDS = ['e1', 'e2', 'e3'] as const
const POOL_DAYS = ['1405-09-20', '1405-09-21', '1405-09-22'] as const
const BASE_TS = 1_700_000_000_000

/**
 * تولید AppState معتبر و نرمال:
 * - هر شناسه‌ی یکتا در یک state حداکثر یک بار می‌آید.
 * - timestampهای هر موجودیت در کل دامنه متمایزند تا سیاست tie-break (برنده‌شدن remote در تساوی)
 *   که عمداً نامتقارن است، خاصیت جابه‌جاپذیری داده را مخدوش نکند.
 * - کلیدهای map و آرایه‌ها به شکل یکنواخت مرتب می‌شوند تا مقایسه مستقل از ترتیب درج باشد.
 */
function arbAppState(): fc.Arbitrary<AppState> {
  const arbOffset = fc.integer({ min: 1, max: 500 })
  const arbReset = fc.constantFrom(0, BASE_TS + 120, BASE_TS + 260)

  const arbLists = fc.uniqueArray(
    fc.constantFrom(...POOL_LIST_IDS).chain((id) =>
      arbOffset.map((off) => ({
        id,
        name: `لیست ${id}`,
        color: '#0090ff',
        sortOrder: id === 'inbox' ? 0 : 1,
        createdAt: BASE_TS,
        updatedAt: BASE_TS + (id === 'inbox' ? 1 : off * 2),
      })),
    ),
    { selector: (x) => x.id, minLength: 1, maxLength: POOL_LIST_IDS.length },
  ).map((lists) =>
    lists.some((l) => l.id === 'inbox')
      ? lists
      : [{ id: 'inbox', name: 'لیست inbox', color: '#0090ff', sortOrder: 0, createdAt: BASE_TS, updatedAt: BASE_TS + 1 }, ...lists],
  )

  // شرط لازمه‌ی جابه‌جاپذیری: updatedAt یکسان ⇒ رکورد یکسان ( حتی listId ).
  // چون سیاست tie-break ( برنده‌شدن remote در تساوی ) نامتقارن است، اگر دو دستگاه نسخه‌های متفاوت با
  // updatedAt برابر داشته باشند ( مثل تسک یکسان در دو لیست ) نتیجه به جهت merge وابسته می‌شود.
  // در اپ واقعی هر ویرایش updatedAt را جلو می‌برد ( touch )، پس این حالت فقط در نظری رخ می‌دهد؛
  // آن محدودیت در mergeTieBreak.test.ts به‌صورت صریح و ثابت مستند شده است.
  const arbTasks = fc.uniqueArray(
    fc.record({
      id: fc.constantFrom(...POOL_TASK_IDS),
      off: arbOffset,
    }).map(({ id, off }) => ({
      id,
      title: `تسک ${id}`,
      listId: POOL_LIST_IDS[(id.charCodeAt(1) + off) % POOL_LIST_IDS.length],
      priority: 0 as const,
      dueDate: '1405-09-22',
      done: off % 2 === 0,
      subtasks: [],
      createdAt: BASE_TS,
      updatedAt: BASE_TS + 1000 + off * 2,
    })),
    { selector: (x) => x.id, maxLength: POOL_TASK_IDS.length },
  )

  const arbHabits = fc.uniqueArray(
    fc.constantFrom(...POOL_HABIT_IDS).chain((id) =>
      arbOffset.map((off) => ({
        id,
        name: `عادت ${id}`,
        color: '#46a758',
        targetPerWeek: 7,
        archived: false,
        createdAt: BASE_TS,
        updatedAt: BASE_TS + 2000 + off * 2,
      })),
    ),
    { selector: (x) => x.id, maxLength: POOL_HABIT_IDS.length },
  )

  const arbEvents = fc.uniqueArray(
    fc.constantFrom(...POOL_EVENT_IDS).chain((id) =>
      arbOffset.map((off) => ({
        id,
        title: `رویداد ${id}`,
        date: '1385-06-22',
        repeatYear: true,
        type: 'birthday' as const,
        createdAt: BASE_TS,
        updatedAt: BASE_TS + 3000 + off * 2,
      })),
    ),
    { selector: (x) => x.id, maxLength: POOL_EVENT_IDS.length },
  )

  const arbChecks = fc.dictionary(
    fc.constantFrom(...POOL_HABIT_IDS),
    fc.dictionary(fc.constantFrom(...POOL_DAYS), fc.integer({ min: 1, max: 400 }).map((n) => BASE_TS + 4000 + n * 2), { maxKeys: 2 }),
    { maxKeys: POOL_HABIT_IDS.length },
  )

  const arbUndone = fc.dictionary(
    fc.constantFrom(...POOL_HABIT_IDS),
    fc.dictionary(fc.constantFrom(...POOL_DAYS), fc.integer({ min: 1, max: 400 }).map((n) => BASE_TS + 4001 + n * 2), { maxKeys: 2 }),
    { maxKeys: POOL_HABIT_IDS.length },
  )

  const arbHabitEvents = fc.dictionary(
    fc.constantFrom(...POOL_HABIT_IDS),
    fc.dictionary(
      fc.constantFrom(...POOL_DAYS),
      fc.uniqueArray(
        fc.record({
          slot: fc.integer({ min: 1, max: 400 }),
          delta: fc.constantFrom(1 as const, -1 as const),
        }).map(({ slot, delta }) => ({ at: BASE_TS + 5000 + slot * 2, delta })),
        { selector: (e) => `${e.at}:${e.delta}`, maxLength: 3 },
      ),
      { maxKeys: 2 },
    ),
    { maxKeys: POOL_HABIT_IDS.length },
  )

  const arbTombstones = fc.dictionary(
    fc.constantFrom(
      ...POOL_TASK_IDS.map((id) => tombstoneKey('task', id)),
      ...POOL_HABIT_IDS.map((id) => tombstoneKey('habit', id)),
      ...POOL_EVENT_IDS.map((id) => tombstoneKey('event', id)),
      ...POOL_LIST_IDS.filter((id) => id !== 'inbox').map((id) => tombstoneKey('list', id)),
    ),
    fc.integer({ min: 1, max: 350 }).map((n) => BASE_TS + n * 2 + 1),
    { maxKeys: 6 },
  )

  return fc.record({
    lists: arbLists,
    tasks: arbTasks,
    habits: arbHabits,
    events: arbEvents,
    checks: arbChecks,
    undone: arbUndone,
    habitEvents: arbHabitEvents,
    tombstones: arbTombstones,
    resetAt: arbReset,
  }).map((r) => {
    const resetAt = r.resetAt
    // در یک state واقعی، هیچ رکوردی توسط سنگ‌قبر خود همان state یا resetAt خودش کشته نشده است (به‌جز inbox)
    const isAlive = (type: 'list' | 'task' | 'habit' | 'event', id: string, updatedAt: number) => {
      if (type === 'list' && id === 'inbox') return true
      if (updatedAt <= resetAt) return false
      const delAt = r.tombstones[tombstoneKey(type, id)] ?? 0
      return delAt < updatedAt
    }

    const lists = r.lists.filter((l) => isAlive('list', l.id, l.updatedAt))
    const tasks = r.tasks.filter((t) => isAlive('task', t.id, t.updatedAt))
    const habits = r.habits.filter((h) => isAlive('habit', h.id, h.updatedAt))
    const events = r.events.filter((e) => isAlive('event', e.id, e.updatedAt))

    const aliveListIds = new Set<string>(lists.map((l) => l.id))
    const aliveHabitIds = new Set<string>(habits.map((h) => h.id))

    // یک state معتبرِ در حالت عادی فقط به لیست‌ها و عادت‌های زنده‌ی خودش ارجاع می‌دهد
    const validTasks = tasks.filter((t) => aliveListIds.has(t.listId))

    const habitChecks: AppState['habitChecks'] = {}
    const habitUndone: AppState['habitUndone'] = {}
    for (const id of new Set([...Object.keys(r.checks), ...Object.keys(r.undone)])) {
      if (aliveHabitIds.has(id)) {
        if (r.checks[id] && Object.keys(r.checks[id]).length > 0) habitChecks[id] = r.checks[id]
        if (r.undone[id] && Object.keys(r.undone[id]).length > 0) habitUndone[id] = r.undone[id]
      } else if (resetAt > 0 && r.undone[id]) {
        const postReset = Object.fromEntries(Object.entries(r.undone[id]).filter(([, ts]) => ts > resetAt))
        if (Object.keys(postReset).length > 0) habitUndone[id] = postReset
      }
    }

    const habitEvents: AppState['habitEvents'] = {}
    for (const [id, byDay] of Object.entries(r.habitEvents)) {
      if (!aliveHabitIds.has(id)) continue
      const nonEmpty = Object.fromEntries(Object.entries(byDay).filter(([, evs]) => evs.length > 0))
      if (Object.keys(nonEmpty).length > 0) habitEvents[id] = nonEmpty
    }

    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      lists,
      tasks: validTasks,
      habits,
      habitChecks,
      habitUndone,
      habitEvents,
      events,
      tombstones: finalizeTombstones(r.tombstones, resetAt, new Set()),
      resetAt,
      settings: { theme: 'system', weekStart: 0, showCompletedToday: true },
    }
  })
}

/** هم‌ارزی داده‌های همگام‌سازی‌شده بدون در نظر گرفتن برچسب پاک‌سازی داخلی habitUndone عادت‌های حذف‌شده */
function sameSyncedCollections(a: AppState, b: AppState): boolean {
  return sameData(
    { ...a, habitUndone: {} },
    { ...b, habitUndone: {} },
  )
}

/**
 * هم‌ارزی داده‌های کاربر بدون listId تسک‌ها.
 * listId یک تسک به «کدام نسخه از تسک برنده شد» × «کدام لیست‌ها در آن merge زنده‌اند» وابسته است؛
 * در تعارض حذف لیست بین دستگاه‌ها این دو به ترتیب merge بستگی دارند ( مستند در mergeTieBreak.test.ts ).
 * به‌جایش invariantهای «نبود تسک یتیم» و «همگرایی» در خود تست‌ها بررسی می‌شوند.
 */
function withoutTaskListId(s: AppState): AppState {
  return {
    ...s,
    habitUndone: {},
    tasks: s.tasks.map((t) => ({ ...t, listId: 'inbox' })),
  }
}

test.prop([arbAppState(), arbAppState()])(
  'mergeStates is commutative when no record shares updatedAt across devices (local settings excluded)',
  (a, b) => {
    const ab = mergeStates(a, b)
    const ba = mergeStates(b, a)
    expect(ab.resetAt).toBe(ba.resetAt)
    expect(sameSyncedCollections(ab, ba)).toBe(true)
  },
)

test.prop([arbAppState()])(
  'mergeStates is idempotent (fixpoint): merge(m, m) equals m on normalized states',
  (a) => {
    const normalized = mergeStates(a, a)
    const twice = mergeStates(normalized, normalized)
    expect(sameSyncedCollections(twice, normalized)).toBe(true)
    expect(twice.resetAt).toBe(normalized.resetAt)
  },
)

test.prop([arbAppState(), arbAppState(), arbAppState()])(
  'mergeStates is associative on all synced collections and never loses or orphans tasks under 3-way merge',
  (a, b, c) => {
    const left = mergeStates(mergeStates(a, b), c)
    const right = mergeStates(a, mergeStates(b, c))
    expect(left.resetAt).toBe(right.resetAt)
    expect(sameData(withoutTaskListId(left), withoutTaskListId(right))).toBe(true)

    // اگر هیچ دستگاهی لیستی را که دستگاه دیگر هنوز زنده دارد حذف یا با resetAt پاک نکرده باشد،
    // mergeStates روی تمام فیلدها از جمله listId تسک‌ها دقیقاً شرکت‌پذیر است
    const states = [a, b, c]
    const hasCrossDeviceListConflict = states.some((s1, i) =>
      states.some((s2, j) =>
        i !== j && s1.lists.some((l) =>
          l.id !== 'inbox' && (
            (s2.tombstones[`list:${l.id}`] ?? 0) >= l.updatedAt ||
            (s2.resetAt > 0 && l.updatedAt <= s2.resetAt)
          ),
        ),
      ),
    )
    if (!hasCrossDeviceListConflict) {
      expect(sameSyncedCollections(left, right)).toBe(true)
    }

    // در هر صورت، پس از یک merge دیگر روی دو نتیجه، به نقطه‌ی ثابت می‌رسیم و هیچ تسکی گم یا یتیم نمی‌شود
    // ( listId را از این مقایسه بیرون نگه می‌داریم چون در تعارض حذف لیست به ترتیب merge وابسته است )
    const ab = mergeStates(left, right)
    const ba = mergeStates(right, left)
    expect(sameData(withoutTaskListId(ab), withoutTaskListId(ba))).toBe(true)
    expect(sameSyncedCollections(mergeStates(ab, ab), ab)).toBe(true)
    expect(sameSyncedCollections(mergeStates(ba, ba), ba)).toBe(true)
    const aliveLists = new Set(left.lists.map((l) => l.id))
    for (const t of left.tasks) expect(aliveLists.has(t.listId)).toBe(true)
    for (const t of right.tasks) expect(aliveLists.has(t.listId)).toBe(true)
  },
)

test.prop([arbAppState(), arbAppState()])(
  'mergeStates always preserves inbox, keeps no orphan task listId, and retains local settings',
  (a, b) => {
    const merged = mergeStates(a, b)
    expect(merged.lists.some((l) => l.id === 'inbox')).toBe(true)
    const aliveLists = new Set(merged.lists.map((l) => l.id))
    for (const t of merged.tasks) {
      expect(aliveLists.has(t.listId)).toBe(true)
    }
    expect(merged.settings).toEqual(a.settings)
    // اطمینان از اینکه ادغام مستقیم اسلایس‌ها هم همین نتیجه را می‌دهد
    const tombstones = mergeTombstones(a.tombstones, b.tombstones)
    const resetAt = Math.max(a.resetAt, b.resetAt)
    const tasksDirect = mergeTasksSlice(a, b, { tombstones, resetAt })
    const habitsDirect = mergeHabitsSlice(a, b, { tombstones, resetAt })
    const eventsDirect = mergeEventsSlice(a, b, { tombstones, resetAt })
    expect(merged.tasks).toEqual(tasksDirect.state.tasks)
    expect(merged.habits).toEqual(habitsDirect.state.habits)
    expect(merged.events).toEqual(eventsDirect.state.events)
  },
)
