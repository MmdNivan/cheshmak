// ─── نقطه‌ی انتخاب پلتفرم ( فعلاً وب؛ در فاز Capacitor آداپتور اندروید اضافه می‌شود ) ─

import type { BackupPort } from '../core/ports/backup'
import type { LifecyclePort } from '../core/ports/lifecycle'
import type { LoggerPort } from '../core/ports/logger'
import type { NotificationPort } from '../core/ports/notifications'
import type { ConfigStore, KeyValueStore, SecretStore } from '../core/ports/storage'
import type { UpdatePort } from '../core/ports/updates'
import { createWebBackup } from './web/backup.web'
import { createWebLifecycle } from './web/lifecycle.web'
import { createWebLogger } from './web/logger.web'
import { createWebNotifications } from './web/notifications.web'
import { createWebConfigStore, createWebKeyValueStore, createWebSecretStore } from './web/storage.web'
import { createWebUpdates } from './web/updates.web'

export interface PlatformBundle {
  storage: KeyValueStore
  config: ConfigStore
  secrets: SecretStore
  notifications: NotificationPort
  lifecycle: LifecyclePort
  backup: BackupPort
  updates: UpdatePort
  logger: LoggerPort
}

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
