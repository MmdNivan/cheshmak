// ─── قرارداد بسته‌ی پلتفرم ( مشترک بین آداپتور وب و Capacitor ) ──────────────────

import type { BackupPort } from '../core/ports/backup'
import type { LifecyclePort } from '../core/ports/lifecycle'
import type { LoggerPort } from '../core/ports/logger'
import type { NotificationPort } from '../core/ports/notifications'
import type { ConfigStore, KeyValueStore, SecretStore } from '../core/ports/storage'
import type { UpdatePort } from '../core/ports/updates'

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
