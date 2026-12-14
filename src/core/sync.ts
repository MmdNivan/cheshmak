// ─── تایپ‌ها و ابزارهای پایه‌ی همگام‌سازی ──────────────────────────────────────

/** نسخه‌ی فعلی اسکیمای ذخیره‌سازی و همگام‌سازی */
export const CURRENT_SCHEMA_VERSION = 1

/** پایه‌ی هر رکورد قابل همگام‌سازی: شناسه‌ی یکتا + زمان آخرین تغییر + حذف نرم */
export interface Syncable {
  id: string
  updatedAt: number
  deleted: boolean
}

/** پالت رنگ مشترک فیچرها */
export const PALETTE = [
  '#e5484d', '#f76b15', '#ffb224', '#46a758',
  '#0090ff', '#8e4ec6', '#e93d82', '#8d8d8d',
] as const

/**
 * ادغام دو لیست رکورد بر اساس id؛ تکراری‌ها پاک می‌شوند.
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
