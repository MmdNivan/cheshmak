// ─── قرارداد پشتیبان‌گیری و اشتراک‌گذاری فایل ( Web Blob / Capacitor Filesystem ) ─

/** خروجی از دید کاربر چه شکلی دارد: دانلود فایل در وب، باز شدن Share sheet در اندروید */
export type BackupExportMode = 'download' | 'share'

export interface BackupPort {
  exportText(filename: string, content: string): Promise<void>
  importText(): Promise<string | null>
  /**
   * اختیاری است تا fakeها و پیاده‌سازی‌های تست بدون آن بمانند؛ UI وقتی نبود `download` را فرض می‌کند.
   */
  exportMode?: BackupExportMode
}
