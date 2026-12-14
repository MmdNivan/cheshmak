// ─── هماهنگ‌کننده‌ی همگام‌سازی ──────────────────────────────────────────────────
// منطق در syncCore.ts است؛ این فایل آن را به گیت‌هاب، localStorage و store وصل می‌کند.
// توکن و تنظیمات گیت‌هاب در localStorage نگه داشته می‌شوند، نه در فایل داده.

import { useSyncExternalStore } from 'react'
import { flushSave, getState, setState } from './appStore'
import { AuthError, NotFoundError, pull, push } from './github'
import type { GithubConfig } from './github'
import { describeError, runSync } from './syncCore'

const CFG_KEY = 'cheshmak:github'
/** کلید قبلی؛ فقط برای انتقال یک‌باره‌ی تنظیمات بعد از تغییر نام برنامه */
const LEGACY_CFG_KEY = 'yadsar:github'

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error'

export interface SyncSnapshot {
  status: SyncStatus
  message: string
  /** زمان آخرین همگام‌سازی موفق ( میلی‌ثانیه )؛ 0 = هرگز */
  lastSyncAt: number
}

let snap: SyncSnapshot = { status: 'idle', message: '', lastSyncAt: 0 }
const listeners = new Set<() => void>()

function set(p: Partial<SyncSnapshot>): void {
  snap = { ...snap, ...p }
  for (const l of listeners) l()
}

const getSnap = (): SyncSnapshot => snap

export function useSync(): SyncSnapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getSnap,
    getSnap,
  )
}

/** تنظیمات ذخیره‌شده‌ی گیت‌هاب؛ null یعنی هنوز تنظیم نشده */
export function getConfig(): GithubConfig | null {
  try {
    let raw = localStorage.getItem(CFG_KEY)
    // انتقال یک‌باره از کلید قدیمی « yadsar:github »
    if (!raw) {
      const legacy = localStorage.getItem(LEGACY_CFG_KEY)
      if (legacy) {
        localStorage.setItem(CFG_KEY, legacy)
        localStorage.removeItem(LEGACY_CFG_KEY)
        raw = legacy
      }
    }
    if (!raw) return null
    const c = JSON.parse(raw) as Partial<GithubConfig>
    if (!c.owner || !c.repo || !c.token) return null
    return { owner: c.owner, repo: c.repo, token: c.token, path: c.path || 'state.json', branch: c.branch || 'main' }
  } catch {
    return null
  }
}

export function saveConfig(c: GithubConfig | null): void {
  try {
    if (c) localStorage.setItem(CFG_KEY, JSON.stringify(c))
    else localStorage.removeItem(CFG_KEY)
  } catch {
    /* حافظه در دسترس نیست */
  }
}

export type TestResult = 'ok' | 'empty' | 'auth' | 'error'

/** بررسی اتصال بدون نوشتن */
export async function testGithub(c: GithubConfig): Promise<TestResult> {
  try {
    await pull(c)
    return 'ok'
  } catch (e) {
    if (e instanceof NotFoundError) return 'empty'
    if (e instanceof AuthError) return 'auth'
    return 'error'
  }
}

let busy = false

/** یک دور کامل همگام‌سازی */
export async function syncNow(): Promise<{ ok: boolean; message: string }> {
  const cfg = getConfig()
  if (!cfg) return { ok: false, message: 'گیت‌هاب تنظیم نشده' }
  if (busy) return { ok: false, message: 'همگام‌سازی در جریان است' }

  busy = true
  set({ status: 'syncing', message: '' })
  try {
    await flushSave()
    const outcome = await runSync({
      getLocal: getState,
      apply: setState,
      read: () => pull(cfg),
      write: (json, sha) => push(cfg, json, sha, `sync: ${new Date().toISOString()}`),
    })
    if (outcome.kind === 'failed') {
      set({ status: 'error', message: outcome.message })
      return { ok: false, message: outcome.message }
    }
    const message = outcome.kind === 'noop' ? 'به‌روز' : 'همگام شد'
    set({ status: 'ok', message, lastSyncAt: Date.now() })
    return { ok: true, message }
  } catch (e) {
    const message = describeError(e)
    set({ status: 'error', message })
    return { ok: false, message }
  } finally {
    busy = false
  }
}
