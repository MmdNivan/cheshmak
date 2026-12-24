import { describe, expect, it, vi } from 'vitest'
import type { LifecyclePort } from '../core/ports/lifecycle'
import type {
  NotificationPermission,
  NotificationPort,
  ReminderItem,
  ScheduledReminder,
} from '../core/ports/notifications'
import type { ConfigStore } from '../core/ports/storage'
import { assignStableIds, createReminderService, hashReminderKey } from './reminderService'

function memoryConfig(): ConfigStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => { map.set(k, v) },
    remove: async (k) => { map.delete(k) },
  }
}

function fakeWebNotifications(initialPerm: NotificationPermission = 'granted') {
  const shown: ReminderItem[] = []
  const notifications: NotificationPort = {
    canNotify: () => true,
    supportsScheduling: () => false,
    permission: async () => initialPerm,
    requestPermission: async () => initialPerm,
    show: (item) => { shown.push(item) },
    schedule: async () => {},
    cancel: async () => {},
  }
  return { notifications, shown }
}

function fakeNativeNotifications(initialPerm: NotificationPermission = 'granted') {
  let perm = initialPerm
  const active = new Map<number, ScheduledReminder>()
  const scheduleLog: ScheduledReminder[] = []
  const cancelLog: number[] = []
  const notifications: NotificationPort = {
    canNotify: () => true,
    supportsScheduling: () => true,
    permission: async () => perm,
    requestPermission: async () => perm,
    show: () => {},
    schedule: async (item) => {
      active.set(item.id, item)
      scheduleLog.push(item)
    },
    cancel: async (id) => {
      // لغو ID ناموجود باید امن و بدون خطا باشد
      active.delete(id)
      cancelLog.push(id)
    },
    getPendingIds: async () => [...active.keys()],
  }
  return {
    notifications,
    active,
    scheduleLog,
    cancelLog,
    setPerm: (p: NotificationPermission) => { perm = p },
  }
}

const noopLifecycle: LifecyclePort = {
  isOnline: () => true,
  onOnline: () => () => {},
  onOffline: () => () => {},
  onForeground: () => () => {},
  onBackground: () => () => {},
  onBack: () => () => {},
}

describe('stable 31-bit native IDs', () => {
  it('is deterministic, positive 31-bit integer, and resolves collisions stably regardless of input order', () => {
    const a: ReminderItem = { key: 'task:a:1405-09-22', title: 'A', body: 'B', at: 1000 }
    const b: ReminderItem = { key: 'task:b:1405-09-22', title: 'B', body: 'B', at: 2000 }

    const id1 = hashReminderKey(a.key)
    const id2 = hashReminderKey(a.key)
    expect(id1).toBe(id2)
    expect(id1).toBeGreaterThanOrEqual(1)
    expect(id1).toBeLessThanOrEqual(0x7fffffff)

    const r1 = assignStableIds([a, b])
    const r2 = assignStableIds([b, a])
    expect(r1).toEqual(r2)
    expect(new Set(r1.map((x) => x.id)).size).toBe(2)
  })
})

describe('createReminderService', () => {
  it('shows each due reminder only once by persisting sent keys in ConfigStore (web path)', async () => {
    const { notifications, shown } = fakeWebNotifications('granted')
    const due: ReminderItem[] = [{ key: 'task:1:1405-09-22', title: 'تست', body: 'موعد', at: 1000 }]
    const svc = createReminderService({
      getState: () => ({}),
      subscribeState: () => () => {},
      collectDue: () => due,
      notifications,
      config: memoryConfig(),
      lifecycle: noopLifecycle,
    })

    expect(await svc.checkOnce()).toHaveLength(1)
    expect(await svc.checkOnce()).toHaveLength(0)
    expect(shown.map((x) => x.key)).toEqual(['task:1:1405-09-22'])
  })

  it('does nothing when notification permission is not granted', async () => {
    const { notifications, shown } = fakeWebNotifications('default')
    const svc = createReminderService({
      getState: () => ({}),
      subscribeState: () => () => {},
      collectDue: () => [{ key: 'k', title: 't', body: 'b', at: 1 }],
      notifications,
      config: memoryConfig(),
      lifecycle: noopLifecycle,
    })

    expect(await svc.checkOnce()).toEqual([])
    expect(shown).toEqual([])
  })

  it('reconciles upcoming reminders idempotently, reschedules edits, cancels removed items, and cleans orphan OS IDs', async () => {
    const { notifications, active, scheduleLog, cancelLog, setPerm } = fakeNativeNotifications('granted')
    const config = memoryConfig()
    let items: ReminderItem[] = [
      { key: 'task:1:1405-09-22', title: 'جلسه', body: 'موعد تسک', at: 10_000 },
      { key: 'habit:h1:1405-09-22', title: 'ورزش', body: 'عادت', at: 12_000 },
    ]

    // شبیه‌سازی یک یادآور یتیم از قبل در سیستم‌عامل
    active.set(999999, { id: 999999, key: 'orphan', title: 'قدیمی', body: 'یتیم', at: 1 })

    const svc = createReminderService({
      getState: () => ({}),
      subscribeState: () => () => {},
      collectDue: () => [],
      collectUpcoming: () => items,
      notifications,
      config,
      lifecycle: noopLifecycle,
    })

    // دور ۱: هر دو ثبت می‌شوند و مورد یتیم لغو می‌شود
    const first = await svc.reconcile()
    expect(first).toHaveLength(2)
    expect(scheduleLog).toHaveLength(2)
    expect(cancelLog).toEqual([999999])
    expect(active.size).toBe(2)

    // دور ۲ ( idempotent ): هیچ schedule یا cancel تازه‌ای نباید رخ دهد
    await svc.reconcile()
    expect(scheduleLog).toHaveLength(2)
    expect(cancelLog).toEqual([999999])

    // ویرایش ساعت و عنوان تسک ۱ + حذف عادت h1
    const t1Id = first.find((x) => x.key === 'task:1:1405-09-22')!.id
    const h1Id = first.find((x) => x.key === 'habit:h1:1405-09-22')!.id
    items = [{ key: 'task:1:1405-09-22', title: 'جلسه‌ی جدید', body: 'موعد تسک', at: 15_000 }]

    await svc.reconcile()
    expect(scheduleLog).toHaveLength(3)
    expect(scheduleLog[2]).toMatchObject({ id: t1Id, title: 'جلسه‌ی جدید', at: 15_000 })
    expect(cancelLog).toContain(h1Id)
    expect(active.has(h1Id)).toBe(false)
    expect(active.get(t1Id)?.title).toBe('جلسه‌ی جدید')

    // بدون مجوز اعلان، هیچ زمان‌بندی تازه‌ای انجام نمی‌شود
    setPerm('denied')
    items = [{ key: 'task:2:1405-09-23', title: 'جدید', body: 'تست', at: 20_000 }]
    expect(await svc.reconcile()).toEqual([])
    expect(scheduleLog).toHaveLength(3)
  })

  it('handles forced hash collisions deterministically with wrap-around at MAX_NATIVE_ID', () => {
    const items: ReminderItem[] = [
      { key: 'task:c:1405-09-22', title: 'C', body: 'B', at: 3000 },
      { key: 'task:a:1405-09-22', title: 'A', body: 'B', at: 1000 },
      { key: 'task:b:1405-09-22', title: 'B', body: 'B', at: 2000 },
    ]
    const collideAtMax = () => 0x7fffffff
    const assigned = assignStableIds(items, collideAtMax)
    expect(assigned.map((x) => ({ key: x.key, id: x.id }))).toEqual([
      { key: 'task:a:1405-09-22', id: 0x7fffffff },
      { key: 'task:b:1405-09-22', id: 1 },
      { key: 'task:c:1405-09-22', id: 2 },
    ])
  })

  it('reconciles immediately when subscribed clock emits (midnight / timezone / manual clock jump)', async () => {
    const { notifications, scheduleLog } = fakeNativeNotifications('granted')
    const clockListeners = new Set<() => void>()
    let runs = 0
    const svc = createReminderService({
      getState: () => ({}),
      subscribeState: () => () => {},
      subscribeClock: (fn) => {
        clockListeners.add(fn)
        return () => { clockListeners.delete(fn) }
      },
      collectDue: () => [],
      collectUpcoming: () => {
        runs++
        return [{ key: `task:t:1405-09-22`, title: 'تست', body: 'متن', at: 50_000 }]
      },
      notifications,
      config: memoryConfig(),
      lifecycle: noopLifecycle,
    })

    const stop = svc.start()
    // صبر کنیم دور اولیه‌ی start تمام شود
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
    const before = runs

    clockListeners.forEach((fn) => fn())
    await vi.waitFor(() => expect(runs).toBeGreaterThan(before))
    expect(scheduleLog.length).toBeGreaterThanOrEqual(1)
    stop()
    expect(clockListeners.size).toBe(0)
  })

  it('recovers cleanly from schedule failure, cancel failure, getPendingIds failure, and config.set failure', async () => {
    const warn = vi.fn()
    const logger = { debug: vi.fn(), warn, error: vi.fn() }
    const config = memoryConfig()
    const active = new Map<number, ScheduledReminder>()
    let failScheduleFor = new Set<string>(['task:bad:1405-09-22'])
    let failCancel = true
    let failPending = true
    let failConfigSet = true
    const failingConfig: ConfigStore = {
      get: config.get,
      set: async (k, v) => {
        if (failConfigSet) throw new Error('config write failed')
        await config.set(k, v)
      },
      remove: config.remove,
    }

    const notifications: NotificationPort = {
      canNotify: () => true,
      supportsScheduling: () => true,
      permission: async () => 'granted',
      requestPermission: async () => 'granted',
      show: () => {},
      schedule: async (item) => {
        if (failScheduleFor.has(item.key)) throw new Error('schedule failed')
        active.set(item.id, item)
      },
      cancel: async (id) => {
        if (failCancel) throw new Error('cancel failed')
        active.delete(id)
      },
      getPendingIds: async () => {
        if (failPending) throw new Error('os pending failed')
        return [...active.keys()]
      },
    }

    let items: ReminderItem[] = [
      { key: 'task:ok:1405-09-22', title: 'موفق', body: 'B', at: 10_000 },
      { key: 'task:bad:1405-09-22', title: 'ناموفق', body: 'B', at: 20_000 },
    ]

    const svc = createReminderService({
      getState: () => ({}),
      subscribeState: () => () => {},
      collectDue: () => [],
      collectUpcoming: () => items,
      notifications,
      config: failingConfig,
      lifecycle: noopLifecycle,
      logger,
    })

    // دور ۱: schedule یکی شکست می‌خورد، getPendingIds و config.set شکست می‌خورند ولی آن یکی موفق ثبت می‌شود
    await svc.reconcile()
    expect(active.size).toBe(1)

    // دور ۲: خطاها رفع شده؛ آیتم قبلاً ناموفق زمان‌بندی می‌شود و قبلی بدون schedule مجدد حفظ می‌شود
    failScheduleFor.clear()
    failPending = false
    failConfigSet = false
    await svc.reconcile()
    expect(active.size).toBe(2)

    // دور ۳: حذف یک آیتم در حالی که cancel و config.set شکست می‌خورند؛ دور ۴ با getPendingIds ایتام را پاک می‌کند
    items = [items[0]]
    await svc.reconcile()
    expect(active.size).toBe(2) // cancel شکست خورد

    failCancel = false
    failConfigSet = false
    await svc.reconcile()
    expect(active.size).toBe(1) // getPendingIds شناسه‌ی یتیم مانده از دور ۳ را پاک کرد
    expect(warn).toHaveBeenCalled()
  })
  it('keeps the scheduled entry for retry when cancel fails and getPendingIds is unavailable, so the orphan is never lost', async () => {
    const active = new Map<number, ScheduledReminder>()
    const scheduleLog: ScheduledReminder[] = []
    let failCancel = true
    const notifications: NotificationPort = {
      canNotify: () => true,
      supportsScheduling: () => true,
      permission: async () => 'granted',
      requestPermission: async () => 'granted',
      show: () => {},
      schedule: async (item) => {
        active.set(item.id, item)
        scheduleLog.push(item)
      },
      cancel: async (id) => {
        if (failCancel) throw new Error('cancel failed')
        active.delete(id)
      },
      // عمداً getPendingIds وجود ندارد ( پلتفرمی بدون فهرست اعلان‌های در صف )
    }
    let items: ReminderItem[] = [{ key: 'task:1:1405-09-22', title: 'جلسه', body: 'موعد', at: 10_000 }]
    const svc = createReminderService({
      getState: () => ({}),
      subscribeState: () => () => {},
      collectDue: () => [],
      collectUpcoming: () => items,
      notifications,
      config: memoryConfig(),
      lifecycle: noopLifecycle,
    })

    await svc.reconcile()
    expect(active.size).toBe(1)
    const scheduledId = scheduleLog[0].id

    // آیتم حذف می‌شود ولی cancel شکست می‌خورد: اعلان در سیستم‌عامل می‌ماند
    items = []
    await svc.reconcile()
    expect(active.has(scheduledId)).toBe(true)

    // شناسه باید در وضعیت ما بماند تا دور بعد دوباره لغو شود؛ وگرنه اعلان یتیم برای همیشه می‌ماند
    failCancel = false
    await svc.reconcile()
    expect(active.has(scheduledId)).toBe(false)
  })

  it('reports only the reminders that were actually scheduled', async () => {
    let failOne = true
    const notifications: NotificationPort = {
      canNotify: () => true,
      supportsScheduling: () => true,
      permission: async () => 'granted',
      requestPermission: async () => 'granted',
      show: () => {},
      schedule: async (item) => {
        if (item.key === 'task:bad:1405-09-22' && failOne) throw new Error('schedule failed')
      },
      cancel: async () => {},
    }
    const svc = createReminderService({
      getState: () => ({}),
      subscribeState: () => () => {},
      collectDue: () => [],
      collectUpcoming: () => [
        { key: 'task:ok:1405-09-22', title: 'ok', body: 'b', at: 10_000 },
        { key: 'task:bad:1405-09-22', title: 'bad', body: 'b', at: 20_000 },
      ],
      notifications,
      config: memoryConfig(),
      lifecycle: noopLifecycle,
    })

    const first = await svc.reconcile()
    expect(first.map((x) => x.key)).toEqual(['task:ok:1405-09-22'])

    failOne = false
    const second = await svc.reconcile()
    expect(second.map((x) => x.key).sort()).toEqual(['task:bad:1405-09-22', 'task:ok:1405-09-22'])
  })

  it('aborts the cycle without touching the OS when the scheduled map cannot be read from storage', async () => {
    const scheduleCalls: ScheduledReminder[] = []
    const cancelCalls: number[] = []
    const notifications: NotificationPort = {
      canNotify: () => true,
      supportsScheduling: () => true,
      permission: async () => 'granted',
      requestPermission: async () => 'granted',
      show: () => {},
      schedule: async (item) => { scheduleCalls.push(item) },
      cancel: async (id) => { cancelCalls.push(id) },
    }
    const backing = memoryConfig()
    let failRead = true
    const flakyConfig: ConfigStore = {
      get: async (k) => {
        if (failRead) throw new Error('storage unreadable')
        return backing.get(k)
      },
      set: backing.set,
      remove: backing.remove,
    }
    const warn = vi.fn()
    const svc = createReminderService({
      getState: () => ({}),
      subscribeState: () => () => {},
      collectDue: () => [],
      collectUpcoming: () => [{ key: 'task:1:1405-09-22', title: 'جلسه', body: 'موعد', at: 10_000 }],
      notifications,
      config: flakyConfig,
      lifecycle: noopLifecycle,
      logger: { debug: vi.fn(), warn, error: vi.fn() },
    })

    // وضعیت قبلی قابل خواندن نیست: این دور هیچ schedule/cancel انجام نمی‌دهد
    expect(await svc.reconcile()).toEqual([])
    expect(scheduleCalls).toEqual([])
    expect(cancelCalls).toEqual([])
    expect(warn).toHaveBeenCalled()

    // دور بعد با خواندن سالم، عادی ادامه می‌دهد
    failRead = false
    expect(await svc.reconcile()).toHaveLength(1)
    expect(scheduleCalls).toHaveLength(1)
  })
})
