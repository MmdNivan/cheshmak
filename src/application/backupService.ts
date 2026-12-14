// ─── سرویس پشتیبان‌گیری، بازیابی و پاک‌سازی امن داده‌ها ────────────────────────

import { MigrationError, SchemaVersionError } from '../core/errors'
import type { BackupPort } from '../core/ports/backup'
import type { ConfigStore } from '../core/ports/storage'
import type { LoggerPort } from '../core/ports/logger'

export type RestoreResult =
  | { ok: true }
  | { ok: false; message: string }

export interface BackupService<TState> {
  exportBackup(state: TState): Promise<void>
  restoreBackup(): Promise<RestoreResult>
}

export interface BackupServiceDeps<TState> {
  backup: BackupPort
  config?: ConfigStore
  preRestoreKey?: string
  getCurrentState?: () => TState
  parseBackup(raw: unknown): TState
  applyState(state: TState): void
  flushSave(): Promise<void>
  logger?: LoggerPort
}

export function createBackupService<TState>(deps: BackupServiceDeps<TState>): BackupService<TState> {
  const preRestoreKey = deps.preRestoreKey ?? 'cheshmak:backup:pre-restore'

  return {
    async exportBackup(state: TState): Promise<void> {
      const filename = `cheshmak-backup-${new Date().toISOString().slice(0, 10)}.json`
      await deps.backup.exportText(filename, JSON.stringify(state))
    },

    async restoreBackup(): Promise<RestoreResult> {
      try {
        const text = await deps.backup.importText()
        if (text === null) return { ok: false, message: '' }
        const raw: unknown = JSON.parse(text)
        const state = deps.parseBackup(raw)
        if (deps.config && deps.getCurrentState) {
          try {
            deps.config.set(preRestoreKey, JSON.stringify(deps.getCurrentState()))
          } catch (e) {
            deps.logger?.warn('ذخیره‌ی کپی پیش از بازیابی شکست خورد', e)
          }
        }
        deps.applyState(state)
        await deps.flushSave()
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
