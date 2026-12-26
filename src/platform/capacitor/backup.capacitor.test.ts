import { Directory, Encoding } from '@capacitor/filesystem'
import { describe, expect, it, vi } from 'vitest'
import {
  base64ToText,
  createCapacitorBackup,
  MAX_IMPORT_BYTES,
  type FilePickerLike,
  type FilesystemLike,
  type PickedFileLike,
  type ShareLike,
} from './backup.capacitor'

/** enumهای واقعی پلاگین؛ آداپتور باید دقیقاً همین‌ها را به filesystem بدهد و خودش چیزی نسازد */
const CACHE_DIR = Directory.Cache
const UTF8 = Encoding.UTF8

function depsOf(filesystem: FilesystemLike, share: ShareLike, picker: FilePickerLike) {
  return { filesystem, share, picker, cacheDirectory: CACHE_DIR, utf8Encoding: UTF8 }
}

/** فایل‌سیستم جعلی با محتوای واقعی در حافظه */
function fakeFilesystem(uri = 'file:///data/user/0/ir.mmdnivan.cheshmak/cache/out.json') {
  const files = new Map<string, string>()
  const fs: FilesystemLike = {
    writeFile: vi.fn(async (opts) => {
      files.set(`${opts.directory ?? ''}/${opts.path}`, String(opts.data))
      return { uri }
    }),
    deleteFile: vi.fn(async (opts) => {
      files.delete(`${opts.directory ?? ''}/${opts.path}`)
    }),
  }
  return { fs, files, uri }
}

function fakeShare() {
  const shared: { files?: string[]; title?: string; dialogTitle?: string }[] = []
  const share: ShareLike = {
    canShare: vi.fn(async () => ({ value: true })),
    share: vi.fn(async (opts) => {
      shared.push(opts)
      return { activityType: 'org.example.app' }
    }),
  }
  return { share, shared }
}

type PickResult = { files: PickedFileLike[] }

/**
 * شبیه‌سازی وفادار به رفتار واقعی @capawesome/capacitor-file-picker:
 * با readData داده را Base64 برمی‌گرداند و size طول بایت‌های فایل اصلی است.
 * ( قبلاً fake متن خام برمی‌گرداند و همین باعث شد باگ decode روی دستگاه دیده نشود )
 */
function pickedFileLikeThePlugin(text: string, name = 'backup.json'): PickResult {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return { files: [{ name, size: bytes.length, data: btoa(bin) }] }
}

function fakePicker(result: PickResult | Error) {
  // همان امضای FilePickerLike.pickFiles تا آرگومان دریافتی قابل بررسی باشد
  const pickFiles = vi.fn<FilePickerLike['pickFiles']>(async () => {
    if (result instanceof Error) throw result
    return result
  })
  const picker: FilePickerLike = { pickFiles }
  return { picker, pickFiles }
}

const noPick = () => fakePicker({ files: [] }).picker
const cancelError = () => new Error('pickFiles canceled.')

describe('createCapacitorBackup', () => {
  it('tells the UI what the export really is: on Android it opens a share sheet, it does not download', () => {    const { fs } = fakeFilesystem()
    const { share } = fakeShare()
    const backup = createCapacitorBackup(depsOf(fs, share, noPick()))
    expect(backup.exportMode).toBe('share')
  })

  it('exports by writing the text to the injected cache directory and sharing the uri the filesystem returned', async () => {
    const { fs } = fakeFilesystem()
    const { share, shared } = fakeShare()
    const backup = createCapacitorBackup(depsOf(fs, share, noPick()))

    await backup.exportText('cheshmak-backup-2026-12-26.json', '{"schemaVersion":2}')

    expect(fs.writeFile).toHaveBeenCalledTimes(1)
    const opts = (fs.writeFile as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0] as {
      path: string
      data: string
      directory?: string
      encoding?: string
    }
    expect(opts.path).toBe('cheshmak-backup-2026-12-26.json')
    expect(opts.data).toBe('{"schemaVersion":2}')
    // دایرکتوری و encoding از بیرون تزریق شده و آداپتور آن‌ها را عوض نمی‌کند
    expect(opts.directory).toBe(CACHE_DIR)
    expect(opts.encoding).toBe(UTF8)

    expect(shared).toHaveLength(1)
    expect(shared[0].files).toEqual(['file:///data/user/0/ir.mmdnivan.cheshmak/cache/out.json'])
    expect(shared[0].title).toBe('cheshmak-backup-2026-12-26.json')
  })

  it('never invents a file path: whatever uri the filesystem returns is what gets shared', async () => {
    const oddUri = 'file:///storage/emulated/0/Android/data/ir.mmdnivan.cheshmak/cache/x.json'
    const { fs } = fakeFilesystem(oddUri)
    const { share, shared } = fakeShare()
    await createCapacitorBackup(depsOf(fs, share, noPick())).exportText('x.json', '{}')
    expect(shared[0].files).toEqual([oddUri])
  })

  it('removes the temporary cache file after sharing, even when the user dismisses the share sheet', async () => {
    const { fs } = fakeFilesystem()
    const dismiss = new Error('Share canceled')
    const share: ShareLike = {
      canShare: async () => ({ value: true }),
      share: vi.fn(async () => {
        throw dismiss
      }),
    }
    const backup = createCapacitorBackup(depsOf(fs, share, noPick()))

    // بستن صفحه‌ی اشتراک خطا می‌دهد؛ فایل موقت باید پاک شود و خطا هم از دست نرود
    await expect(backup.exportText('b.json', 'x')).rejects.toThrow('Share canceled')
    expect(fs.deleteFile).toHaveBeenCalledTimes(1)

    // اگر نوشتن فایل شکست بخورد، تلاشی برای حذف فایلِ هرگز ساخته‌نشده نمی‌شود
    vi.mocked(fs.deleteFile).mockClear()
    const broken: FilesystemLike = {
      writeFile: async () => {
        throw new Error('disk full')
      },
      deleteFile: fs.deleteFile,
    }
    await expect(createCapacitorBackup(depsOf(broken, share, noPick())).exportText('b.json', 'x')).rejects.toThrow('disk full')
    expect(fs.deleteFile).not.toHaveBeenCalled()
  })

  it('imports the picked file content as text, decoding the Base64 the picker really returns', async () => {
    const { fs } = fakeFilesystem()
    const { share } = fakeShare()
    // واقعی‌شکل: پلاگین با readData محتوای فایل را Base64 برمی‌گرداند، نه متن خام
    const { picker, pickFiles } = fakePicker(pickedFileLikeThePlugin('{"a":1}'))
    const backup = createCapacitorBackup(depsOf(fs, share, picker))

    expect(await backup.importText()).toBe('{"a":1}')
    expect(pickFiles).toHaveBeenCalledTimes(1)
    const opts = pickFiles.mock.calls[0][0] as { limit?: number; readData?: boolean; types?: string[] }
    expect(opts.limit).toBe(1)
    expect(opts.readData).toBe(true)
    // فایل‌های JSON روی بعضی ارائه‌دهنده‌ها octet-stream گزارش می‌شوند
    expect(opts.types).toContain('application/json')
    expect(opts.types).toContain('application/octet-stream')
  })

  it('decodes a Persian backup byte-for-byte ( UTF-8 split across Base64 )', async () => {
    const { fs } = fakeFilesystem()
    const { share } = fakeShare()
    const text = JSON.stringify({ schemaVersion: 2, lists: [{ name: 'پیش‌فرض' }], tasks: [{ title: 'تست کامیت ۸' }] })
    const backup = createCapacitorBackup(depsOf(fs, share, fakePicker(pickedFileLikeThePlugin(text)).picker))
    const out = await backup.importText()
    expect(out).toBe(text)
    expect(JSON.parse(out!).tasks[0].title).toBe('تست کامیت ۸')
  })

  it('accepts a data: URL prefix if a provider ever adds one', async () => {
    expect(base64ToText('data:application/json;base64,' + btoa('{"a":1}'))).toBe('{"a":1}')
  })

  it('throws on bytes that are not valid UTF-8 so the service can say the file is invalid', () => {
    // 0xFF هرگز در UTF-8 معتبر نیست؛ بدون fatal یک U+FFFD بی‌صدا جایگزین می‌شد
    expect(() => base64ToText('/w==')).toThrow()
  })

  it('returns null when the user cancels the picker instead of throwing', async () => {
    const { fs } = fakeFilesystem()
    const { share } = fakeShare()
    const backup = createCapacitorBackup(depsOf(fs, share, fakePicker(cancelError()).picker))
    expect(await backup.importText()).toBeNull()
  })

  it('propagates real picker failures so the service can show a real error', async () => {
    const { fs } = fakeFilesystem()
    const { share } = fakeShare()
    const real = new Error('open failed: EACCES')
    const backup = createCapacitorBackup(depsOf(fs, share, fakePicker(real).picker))
    await expect(backup.importText()).rejects.toThrow('open failed: EACCES')
  })

  it('rejects a backup larger than the size limit before trusting its content', async () => {
    const { fs } = fakeFilesystem()
    const { share } = fakeShare()
    const big = fakePicker({ files: [{ name: 'huge.json', size: MAX_IMPORT_BYTES + 1, data: '{}' }] })
    const backup = createCapacitorBackup(depsOf(fs, share, big.picker))
    await expect(backup.importText()).rejects.toThrow(/حد مجاز/)
  })

  it('rejects when the picked file has no readable data', async () => {
    const { fs } = fakeFilesystem()
    const { share } = fakeShare()
    const empty = fakePicker({ files: [{ name: 'x.json', size: 5 }] })
    const backup = createCapacitorBackup(depsOf(fs, share, empty.picker))
    await expect(backup.importText()).rejects.toThrow(/خوانده نشد/)
  })
})
