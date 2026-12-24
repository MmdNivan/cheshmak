// ─── سرویس پشتیبان‌گیری، بازیابی و پاک‌سازی امن داده‌ها ────────────────────────

import { MigrationError, SchemaVersionError } from '../core/errors'
import type { BackupPort } from '../core/ports/backup'
import type { LoggerPort } from '../core/ports/logger'
import type { KeyValueStore } from '../core/ports/storage'

export type RestoreResult =
  | { ok: true }
  | { ok: false; message: string }

export interface BackupService<TState> {
  exportBackup(state: TState): Promise<void>
  /** خروجی متن خام بدون parse یا مهاجرت ( برای نجات داده در خطای SchemaVersionError ) */
  exportRawBackup(rawContent: string, tag?: string): Promise<void>
  restoreBackup(): Promise<RestoreResult>
}

export interface BackupServiceDeps<TState> {
  backup: BackupPort
  /** محل نگهداری کپی پیش از بازیابی ( KeyValueStore تا در Preferences اندروید سنگینی نکند ) */
  storage?: KeyValueStore
  preRestoreKey?: string
  getCurrentState?: () => TState
  parseBackup(raw: unknown): TState
  applyState(state: TState): void
  /**
   * نوشتن مستقیم و قطعی state روی مخزن ( مستقل از dirty بودن store )؛ در شکست reject می‌شود.
   * فقط بعد از موفقیت آن applyState صدا زده می‌شود تا store هرگز داده‌ی ذخیره‌نشده نشان ندهد.
   */
  saveState(state: TState): Promise<void>
  logger?: LoggerPort
}

export function createBackupService<TState>(deps: BackupServiceDeps<TState>): BackupService<TState> {
  const preRestoreKey = deps.preRestoreKey ?? 'cheshmak:backup:pre-restore'

  return {
    async exportBackup(state: TState): Promise<void> {
      const filename = `cheshmak-backup-${new Date().toISOString().slice(0, 10)}.json`
      await deps.backup.exportText(filename, JSON.stringify(state))
    },

    async exportRawBackup(rawContent: string, tag = 'raw'): Promise<void> {
      const filename = `cheshmak-backup-${tag}-${new Date().toISOString().slice(0, 10)}.json`
      await deps.backup.exportText(filename, rawContent)
    },

    async restoreBackup(): Promise<RestoreResult> {
      try {
        const text = await deps.backup.importText()
        if (text === null) return { ok: false, message: '' }
        const raw: unknown = JSON.parse(text)
        const state = deps.parseBackup(raw)
        const prevState = deps.getCurrentState?.()
        if (deps.storage && prevState !== undefined) {
          try {
            await deps.storage.set(preRestoreKey, JSON.stringify(prevState))
          } catch (e) {
            deps.logger?.warn('ذخیره‌ی کپی پیش از بازیابی شکست خورد', e)
          }
        }
        // ترتیب مهم است: اول نوشتن قطعی روی مخزن، بعد جایگزینی store.
        // اگر نوشتن شکست بخورد هیچ چیز عوض نمی‌شود و نیازی به rollback نیست.
        try {
          await deps.saveState(state)
        } catch (e) {
          deps.logger?.warn('ذخیره‌ی داده‌ی بازیابی‌شده روی دستگاه شکست خورد', e)
          return { ok: false, message: 'ذخیره‌ی داده‌ی بازیابی‌شده روی دستگاه ناموفق بود' }
        }
        deps.applyState(state)
        return { ok: true }
      } catch (e) {
        deps.logger?.warn('بازیابی پشتیبان شکست خورد', e)
        if (e instanceof SchemaVersionError) {
          return { ok: false, message: 'نسخه‌ی فایل پشتیبان جدیدتر از این برنامه است؛ ابتدا برنامه را به‌روزرسانی کن' }
        }
        if (e instanceof MigrationError) {
          return { ok: false, message: 'فایل پشتیبان قابل تبدیل به این نسخه نیست' }
        }
        return { ok: false, message: 'فایل پشتیبان معتبر نیست' }
      }
    },
  }
}
