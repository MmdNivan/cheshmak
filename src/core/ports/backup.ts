// ─── قرارداد پشتیبان‌گیری و اشتراک‌گذاری فایل ( Web Blob / Capacitor Filesystem ) ─

export interface BackupPort {
  exportText(filename: string, content: string): Promise<void>
  importText(): Promise<string | null>
}
