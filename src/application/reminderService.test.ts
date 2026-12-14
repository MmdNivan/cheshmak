import { describe, expect, it } from 'vitest'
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
})
