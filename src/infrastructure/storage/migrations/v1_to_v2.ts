// ─── مایگریشن نسخه‌ی ۱ به ۲: کلید occasions → events، حذف نرم → tombstone، resetAt ─
// خالص، غیرمخرب و idempotent: ورودی را تغییر نمی‌دهد، با داده‌ی نیمه‌مهاجرت‌شده هم
// درست کار می‌کند و فیلدهای ناشناخته را نگه می‌دارد.

import { MigrationError } from '../../../core/errors'
import { mergeTombstones, tombstoneKey, type TombstoneEntityType } from '../../../core/sync'

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** ترکیب ایمن events و occasions در صورت هم‌زمانی؛ بدون تغییر آبجکت‌های ورودی */
function migrateEventsArray(raw: Record<string, unknown>): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>()
  const sources = [raw.occasions, raw.events]
  for (const src of sources) {
    if (src === undefined) continue
    if (!Array.isArray(src)) {
      throw new MigrationError('ساختار رویدادها برای مایگریشن معتبر نیست')
    }
    for (const item of src) {
      if (!isRecord(item) || typeof item.id !== 'string') {
        throw new MigrationError('رکورد رویداد برای مایگریشن معتبر نیست')
      }
      const clean: Record<string, unknown> = { ...item }
      delete clean.occasions
      const prev = byId.get(item.id)
      const curAt = typeof clean.updatedAt === 'number' && Number.isFinite(clean.updatedAt) ? clean.updatedAt : 0
      const prevAt = prev && typeof prev.updatedAt === 'number' && Number.isFinite(prev.updatedAt) ? prev.updatedAt : -1
      if (!prev || curAt >= prevAt) byId.set(item.id, clean)
    }
  }
  return [...byId.values()]
}

/** جدا کردن رکوردهای deleted: true از یک آرایه و افزودنشان به نقشه‌ی tombstoneها */
function extractLiveAndTombstones(
  raw: unknown,
  entityType: TombstoneEntityType,
  tombstones: Record<string, number>,
): Record<string, unknown>[] | undefined {
  if (raw === undefined) return undefined
  if (!Array.isArray(raw)) {
    throw new MigrationError(`ساختار مجموعه‌ی ${entityType} برای مایگریشن معتبر نیست`)
  }
  const live: Record<string, unknown>[] = []
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== 'string') {
      throw new MigrationError(`رکورد ${entityType} برای مایگریشن معتبر نیست`)
    }
    if (item.deleted === true) {
      const ts = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : 0
      if (ts > 0) {
        const key = tombstoneKey(entityType, item.id)
        tombstones[key] = Math.max(tombstones[key] ?? 0, ts)
      }
    } else {
      live.push({ ...item })
    }
  }
  return live
}

/**
 * مایگریشن خالص v1 → v2:
 * 1) انتقال occasions به events و حذف کلید occasions
 * 2) انتقال رکوردهای deleted: true به tombstones و حذف آن‌ها از آرایه‌های زنده
 * 3) مقداردهی tombstones و resetAt با حفظ فیلدهای موجود و ناشناخته
 */
export function migrateV1ToV2(data: Record<string, unknown>): Record<string, unknown> {
  const { occasions: _legacyOccasions, ...rest } = data

  if (rest.tombstones !== undefined && !isRecord(rest.tombstones)) {
    throw new MigrationError('ساختار tombstones برای مایگریشن معتبر نیست')
  }

  const tombstones = mergeTombstones({}, isRecord(rest.tombstones) ? (rest.tombstones as Record<string, number>) : {})

  const lists = extractLiveAndTombstones(rest.lists, 'list', tombstones)
  const tasks = extractLiveAndTombstones(rest.tasks, 'task', tombstones)
  const habits = extractLiveAndTombstones(rest.habits, 'habit', tombstones)
  const events = extractLiveAndTombstones(migrateEventsArray(data), 'event', tombstones)

  const resetAt =
    typeof rest.resetAt === 'number' && Number.isFinite(rest.resetAt) && rest.resetAt > 0
      ? rest.resetAt
      : 0

  return {
    ...rest,
    ...(lists !== undefined ? { lists } : {}),
    ...(tasks !== undefined ? { tasks } : {}),
    ...(habits !== undefined ? { habits } : {}),
    events: events ?? [],
    tombstones,
    resetAt,
  }
}
