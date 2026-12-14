// ─── تایپ‌ها و ابزارهای پایه‌ی همگام‌سازی ──────────────────────────────────────

/** نسخه‌ی فعلی اسکیمای ذخیره‌سازی و همگام‌سازی */
export const CURRENT_SCHEMA_VERSION = 2

/** پایه‌ی هر رکورد قابل همگام‌سازی: شناسه‌ی یکتا + زمان آخرین تغییر */
export interface Syncable {
  id: string
  updatedAt: number
}

export type TombstoneEntityType = 'task' | 'list' | 'habit' | 'event'

/** نقشه‌ی فشرده‌ی سنگ‌قبرها: کلید "<entity>:<id>" و مقدار زمان حذف ( ms ) */
export type TombstoneMap = Record<string, number>

/** ساخت کلید یکتای سنگ‌قبر برای یک موجودیت */
export function tombstoneKey(type: TombstoneEntityType, id: string): string {
  return `${type}:${id}`
}

/** ترکیب دو نقشه‌ی سنگ‌قبر: برای هر کلید، جدیدترین زمان حذف برنده است */
export function mergeTombstones(
  a: Readonly<TombstoneMap> = {},
  b: Readonly<TombstoneMap> = {},
): TombstoneMap {
  const out: TombstoneMap = {}
  for (const [k, v] of Object.entries(a)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v
  }
  for (const [k, v] of Object.entries(b)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[k] = Math.max(out[k] ?? 0, v)
    }
  }
  return out
}

/** حذف سنگ‌قبرهای قدیمی‌تر یا هم‌زمان با resetAt و کلیدهای احیا‌شده */
export function finalizeTombstones(
  tombstones: Readonly<TombstoneMap>,
  resetAt: number,
  revivedKeys: ReadonlySet<string>,
): TombstoneMap {
  const out: TombstoneMap = {}
  for (const [k, v] of Object.entries(tombstones)) {
    if (v <= resetAt || revivedKeys.has(k)) continue
    out[k] = v
  }
  return out
}

export interface MergeLiveOptions {
  type: TombstoneEntityType
  tombstones?: Readonly<TombstoneMap>
  /** رکوردهایی با updatedAt <= resetAt نادیده گرفته می‌شوند */
  resetAt?: number
  /** رکوردهایی که هرگز نباید با resetAt یا tombstone حذف شوند ( مثل لیست inbox ) */
  keep?: (item: { id: string }) => boolean
}

export interface MergeLiveResult<T> {
  records: T[]
  /** کلیدهای سنگ‌قبری که چون رکورد بعد از حذف ویرایش شده بود، باید پاک شوند */
  revivedKeys: string[]
}

/**
 * ادغام دو لیست رکورد زنده بر اساس id با رعایت tombstoneها و resetAt.
 * در تساوی زمانی بین دو رکورد، نسخه‌ی دور ( b ) می‌ماند؛
 * در تساوی زمانی بین حذف و ویرایش، حذف ( tombstone ) برنده است.
 */
export function mergeLiveRecords<T extends Syncable>(
  a: readonly T[],
  b: readonly T[],
  options: MergeLiveOptions,
): MergeLiveResult<T> {
  const resetAt = options.resetAt ?? 0
  const tombstones = options.tombstones ?? {}
  const keepFn = options.keep

  const byId = new Map<string, T>()
  for (const list of [a, b]) {
    for (const r of list) {
      if (resetAt > 0 && r.updatedAt <= resetAt && !keepFn?.(r)) continue
      const cur = byId.get(r.id)
      if (!cur || r.updatedAt >= cur.updatedAt) byId.set(r.id, r)
    }
  }

  const records: T[] = []
  const revivedKeys: string[] = []

  for (const r of byId.values()) {
    if (keepFn?.(r)) {
      records.push(r)
      continue
    }
    const key = tombstoneKey(options.type, r.id)
    const deletedAt = tombstones[key] ?? 0
    if (deletedAt > 0 && deletedAt >= r.updatedAt) continue
    if (deletedAt > 0) revivedKeys.push(key)
    records.push(r)
  }

  return { records, revivedKeys }
}

/** پالت رنگ مشترک فیچرها */
export const PALETTE = [
  '#e5484d', '#f76b15', '#ffb224', '#46a758',
  '#0090ff', '#8e4ec6', '#e93d82', '#8d8d8d',
] as const

/**
 * ادغام ساده‌ی دو لیست رکورد بر اساس id ( بدون tombstone؛ برای تست‌ها و مصرف مستقیم ).
 * در تساوی زمانی، نسخه‌ی دور ( b ) به‌عنوان مرجع می‌ماند.
 */
export function mergeRecords<T extends Syncable>(a: readonly T[], b: readonly T[]): T[] {
  const byId = new Map<string, T>(a.map((r) => [r.id, r]))
  for (const r of b) {
    const cur = byId.get(r.id)
    if (!cur || r.updatedAt >= cur.updatedAt) byId.set(r.id, r)
  }
  return [...byId.values()]
}
