import { describe, expect, it } from 'vitest'
import type { LifecyclePort } from '../core/ports/lifecycle'
import type { NotificationPort, NotificationPermission, ReminderItem } from '../core/ports/notifications'
import type { ConfigStore } from '../core/ports/storage'
import { createReminderService } from './reminderService'

function memoryConfig(): ConfigStore {
  const map = new Map<string, string>()
  return {
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => { map.set(k, v) },
    remove: async (k) => { map.delete(k) },
  }
}

function fakeNotifications(initialPerm: NotificationPermission = 'granted') {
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

const noopLifecycle: LifecyclePort = {
  isOnline: () => true,
  onOnline: () => () => {},
  onOffline: () => () => {},
  onForeground: () => () => {},
  onBackground: () => () => {},
  onBack: () => () => {},
}

describe('createReminderService', () => {
  it('shows each due reminder only once by persisting sent keys in ConfigStore', async () => {
    const { notifications, shown } = fakeNotifications('granted')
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
    const { notifications, shown } = fakeNotifications('default')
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
})
