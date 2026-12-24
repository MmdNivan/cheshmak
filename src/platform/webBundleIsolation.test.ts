// ─── تست جداسازی باندل وب از Capacitor ────────────────────────────────────────
// بیلد وب ( PWA ) باید هیچ کد بومی Capacitor نداشته باشد. این تست مکملِ
// architecture.test.ts است: آن‌ها گراف import سورس را بررسی می‌کنند و این یکی خروجی واقعی Vite را.
// اگر dist/ نباشد ( مثلاً در CI تازه ) تست skip می‌شود تا false failure ندهد.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const DIST = resolve(import.meta.dirname, '..', '..', 'dist')

/** همه‌ی فایل‌های JS خروجی بیلد */
function jsFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...jsFiles(full))
    else if (entry.endsWith('.js')) out.push(full)
  }
  return out
}

/** نشانه‌های قطعی runtime پلاگین‌های Capacitor ( نام‌های export واقعی @capacitor/core ) */
const CAPACITOR_MARKERS = [
  'registerPlugin',
  'nativePromise',
  'nativeCallback',
  'createCapacitorPlugin',
  'capacitor://',
  'CapacitorHttp',
]

describe('web bundle isolation from Capacitor', () => {
  const isWebBuild = existsSync(join(DIST, 'sw.js')) // فقط بیلد وب Service Worker دارد

  it.skipIf(!existsSync(DIST) || !isWebBuild)('the web (PWA) build contains no Capacitor runtime code', () => {
    const files = jsFiles(DIST)
    expect(files.length).toBeGreaterThan(0)

    const hits: string[] = []
    for (const file of files) {
      const code = readFileSync(file, 'utf8')
      for (const marker of CAPACITOR_MARKERS) {
        if (code.includes(marker)) hits.push(`${file.split(/[\\/]/).pop()}: ${marker}`)
      }
    }
    expect(hits).toEqual([])
  })
})
