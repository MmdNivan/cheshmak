// ─── پایپ‌لاین نسخه‌بندی و مایگریشن خطی و ایمن برای AppState ────────────────────
// هر مرحله یک تبدیل خالص و غیرمخرب است: ورودی را تغییر نمی‌دهد و در صورت خطا
// بدون تخریب داده‌ی قبلی، MigrationError پرتاب می‌کند.
// اگر نسخه‌ی داده از نسخه‌ی برنامه جدیدتر باشد، SchemaVersionError پرتاب می‌شود.

import { MigrationError, SchemaVersionError } from '../../../core/errors'
import { CURRENT_SCHEMA_VERSION } from '../../../core/sync'
import { migrateV1ToV2 } from './v1_to_v2'

export interface MigrationStep {
  from: number
  to: number
  up(data: Record<string, unknown>): Record<string, unknown>
}

export interface MigrationResult {
  data: Record<string, unknown>
  migrated: boolean
  fromVersion: number
  toVersion: number
}

export type Migrator = (raw: unknown) => MigrationResult

export function createMigrator(steps: readonly MigrationStep[], targetVersion: number): Migrator {
  const byFrom = new Map<number, MigrationStep>()
  for (const step of steps) {
    if (step.to !== step.from + 1) {
      throw new Error(`invalid migration step: ${step.from} -> ${step.to}`)
    }
    if (byFrom.has(step.from)) {
      throw new Error(`duplicate migration step from v${step.from}`)
    }
    byFrom.set(step.from, step)
  }

  return function migrate(raw: unknown): MigrationResult {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new MigrationError('ساختار داده برای مایگریشن معتبر نیست')
    }

    const source = raw as Record<string, unknown>
    const fromVersion = typeof source.schemaVersion === 'number' && Number.isInteger(source.schemaVersion) && source.schemaVersion >= 1
      ? source.schemaVersion
      : 1

    if (fromVersion > targetVersion) {
      throw new SchemaVersionError(fromVersion, targetVersion)
    }

    let current: Record<string, unknown> = { ...source, schemaVersion: fromVersion }
    let version = fromVersion

    while (version < targetVersion) {
      const step = byFrom.get(version)
      if (!step) {
        throw new MigrationError(`مسیر مایگریشن از نسخه‌ی ${version} به ${targetVersion} تعریف نشده است`)
      }
      try {
        current = { ...step.up(current), schemaVersion: step.to }
      } catch (e) {
        if (e instanceof MigrationError) throw e
        throw new MigrationError(`خطا در مایگریشن نسخه‌ی ${step.from} به ${step.to}`, { cause: e })
      }
      version = step.to
    }

    return {
      data: current,
      migrated: fromVersion !== targetVersion,
      fromVersion,
      toVersion: targetVersion,
    }
  }
}

/** مایگریتر پیش‌فرض برنامه ( مراحل v1→v2 و بعدی همین‌جا ثبت می‌شوند ) */
export const migrateAppState: Migrator = createMigrator(
  [{ from: 1, to: 2, up: migrateV1ToV2 }],
  CURRENT_SCHEMA_VERSION,
)
