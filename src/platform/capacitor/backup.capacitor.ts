// ─── پشتیبان‌گیری بومی اندروید ( Filesystem + Share + انتخابگر فایل سیستم ) ───────
// این آداپتور فقط «عملیات فایل» انجام می‌دهد: متن را در Cache می‌نویسد و با Share share می‌کند،
// یا فایل انتخاب‌شده را می‌خواند و متنش را برمی‌گرداند ( انتخابگر محتوا را Base64 می‌دهد و اینجا
// به متن UTF-8 رمزگشایی می‌شود ). هیچ parse، migration یا ذخیره‌ی state اینجا انجام نمی‌شود؛
// آن منطق در application/backupService می‌ماند و برای وب و اندروید یکی است.

import type { Directory, Encoding, WriteFileOptions } from '@capacitor/filesystem'
import type { BackupPort } from '../../core/ports/backup'
import type { LoggerPort } from '../../core/ports/logger'

/**
 * زیرمجموعه‌ی لازم از @capacitor/filesystem ( برای تست با fake قابل جایگزینی است ).
 * از نوع‌های واقعی پلاگین استفاده می‌کند تا enum دایرکتوری و encoding با رشته اشتباه نشود.
 */
export interface FilesystemLike {
  writeFile(options: WriteFileOptions): Promise<{ uri: string }>
  deleteFile(options: { path: string; directory?: Directory }): Promise<void>
}

/** زیرمجموعه‌ی لازم از @capacitor/share */
export interface ShareLike {
  canShare(): Promise<{ value: boolean }>
  share(options: { title?: string; text?: string; url?: string; files?: string[]; dialogTitle?: string }): Promise<{ activityType?: string }>
}

/** زیرمجموعه‌ی لازم از @capawesome/capacitor-file-picker */
export interface PickedFileLike {
  name: string
  size: number
  data?: string
}
export interface FilePickerLike {
  pickFiles(options?: { limit?: number; readData?: boolean; types?: string[] }): Promise<{ files: PickedFileLike[] }>
}

export interface CapacitorBackupDeps {
  filesystem: FilesystemLike
  share: ShareLike
  picker: FilePickerLike
  /** مقادیر enum واقعی از @capacitor/filesystem؛ در adapters.capacitor از خود پلاگین تزریق می‌شوند */
  cacheDirectory: Directory
  utf8Encoding: Encoding
  logger?: Pick<LoggerPort, 'warn'>
}

/** سقف حجم فایلی که با readData خوانده می‌شود؛ فایل بکاپ چشمک در حد کیلوبایت است */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024

/** پیام لغو در پیاده‌سازی اندروید پلاگین ( Activity.RESULT_CANCELED → call.reject ) */
const PICKER_CANCELED_MESSAGES = ['pickFiles canceled.', 'pickFiles canceled']

function isPickerCancel(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
  return PICKER_CANCELED_MESSAGES.some((m) => msg.trim().toLowerCase() === m.toLowerCase())
}

/**
 * پلاگین انتخابگر با `readData` محتوای فایل را به‌صورت Base64 برمی‌گرداند ( نه متن خام ).
 * متن خام انتظار داشتن باعث می‌شد JSON.parse روی "eyJ…" بشکند و «فایل معتبر نیست» نشان داده شود.
 * پیشوند `data:…;base64,` هم پذیرفته می‌شود. `fatal: true` یعنی بایت‌های غیر UTF-8 به‌جای متن
 * بی‌معنی خطا می‌دهند؛ متن فارسی بکاپ با TextDecoder درست رمزگشایی می‌شود.
 */
export function base64ToText(base64: string): string {
  const clean = base64.replace(/^data:[^;]*;base64,/, '')
  const bin = atob(clean)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

export function createCapacitorBackup(deps: CapacitorBackupDeps): BackupPort {
  return {
    // روی اندروید فایل دانلود نمی‌شود؛ Share sheet باز می‌شود تا کاربر مقصد را انتخاب کند
    exportMode: 'share',

    /**
     * خروجی: نوشتن در Cache و باز کردن Share sheet.
     * Cache انتخاب شد چون پلاگین Share به‌صورت پیش‌فرض فقط فایل‌های Cache را قابل اشتراک می‌داند.
     */
    async exportText(filename, content) {
      // uri واقعی از خود پلاگین گرفته می‌شود؛ مسیر Cache روی هر دستگاه متفاوت است
      const { uri } = await deps.filesystem.writeFile({
        path: filename,
        data: content,
        directory: deps.cacheDirectory,
        encoding: deps.utf8Encoding,
      })
      try {
        await deps.share.share({ title: filename, files: [uri], dialogTitle: filename })
      } finally {
        // فایل موقت را همیشه پاک می‌کنیم؛ بستن Share sheet هم نباید آن را باقی بگذارد
        try {
          await deps.filesystem.deleteFile({ path: filename, directory: deps.cacheDirectory })
        } catch (e) {
          // پاک‌سازی best-effort است؛ خطای اصلی ( اگر بوده ) از دست نمی‌رود
          deps.logger?.warn('حذف فایل موقت پشتیبان شکست خورد', e)
        }
      }
    },

    /**
     * ورودی: انتخابگر فایل سیستم. `null` فقط وقتی برگردانده می‌شود که کاربر لغو کرده باشد؛
     * خطاهای واقعی throw می‌شوند تا backupService پیام درست نشان دهد.
     */
    async importText() {
      let picked: { files: PickedFileLike[] }
      try {
        picked = await deps.picker.pickFiles({
          limit: 1,
          readData: true,
          // بعضی ارائه‌دهنده‌ها JSON را octet-stream گزارش می‌کنند
          types: ['application/json', 'application/octet-stream'],
        })
      } catch (e) {
        if (isPickerCancel(e)) return null
        throw e
      }
      const file = picked.files[0]
      if (!file) return null

      if (file.size > MAX_IMPORT_BYTES) {
        throw new Error('فایل پشتیبان بزرگ‌تر از حد مجاز است')
      }
      if (typeof file.data !== 'string') {
        throw new Error('محتوای فایل انتخاب‌شده خوانده نشد')
      }
      return base64ToText(file.data)
    },
  }
}
