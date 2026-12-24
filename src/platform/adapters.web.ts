// ─── آداپتور وب: IndexedDB + localStorage، Web Notification، PWA Service Worker ──
// این ماژول هیچ وابستگی به Capacitor ندارد و کل بیلد وب/PWA از همین‌جا ساخته می‌شود.

import { createWebBackup } from './web/backup.web'
import { createWebLifecycle } from './web/lifecycle.web'
import { createWebLogger } from './web/logger.web'
import { createWebNotifications } from './web/notifications.web'
import { createWebConfigStore, createWebKeyValueStore, createWebSecretStore } from './web/storage.web'
import { createWebUpdates } from './web/updates.web'
import type { PlatformBundle } from './types'

export function createPlatform(): PlatformBundle {
  const logger = createWebLogger()
  return {
    storage: createWebKeyValueStore('cheshmak', 'kv'),
    config: createWebConfigStore(logger),
    secrets: createWebSecretStore(logger),
    notifications: createWebNotifications(),
    lifecycle: createWebLifecycle(),
    backup: createWebBackup(),
    updates: createWebUpdates(),
    logger,
  }
}
