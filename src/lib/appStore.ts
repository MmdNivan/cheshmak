// ─── store بیرون از React + ذخیره‌ی خودکار ─────────────────────────────────────

import { useSyncExternalStore } from 'react'
import { emptyState } from './types'
import type { AppState } from './types'
import { loadState, migrateLegacyState, readBackup, saveBackup, saveState } from './db'
import { normalize } from './merge'
import { reducer } from './reducer'
import type { Action } from './reducer'

type Listener = () => void

let state: AppState = emptyState()
let loaded = false
let saveTimer: ReturnType<typeof setTimeout> | undefined

const listeners = new Set<Listener>()

function emit(): void {
  for (const l of listeners) l()
}

export function getState(): AppState {
  return state
}

export function dispatch(action: Action): void {
  setState(reducer(state, action))
}

/** جایگزینی کامل state ( نتیجه‌ی همگام‌سازی یا بازیابی ) و ذخیره‌ی آن */
export function setState(next: AppState): void {
  state = next
  emit()
  if (loaded) scheduleSave()
}

/** بلافاصله روی دیسک می‌نویسد؛ قبل از خواندن برای همگام‌سازی به کار می‌رود */
export async function flushSave(): Promise<void> {
  clearTimeout(saveTimer)
  if (loaded) await persist()
}

/** آخرین تغییر محلی هنوز ذخیره نشده؟ */
export function hasPendingSave(): boolean {
  return saveTimer !== undefined
}

function subscribe(l: Listener): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** عضویت بیرون از React در تغییرهای state ( برای همگام‌سازی خودکار ) */
export function subscribeState(l: Listener): () => void {
  return subscribe(l)
}

/**
 * کل state؛ با هر تغییر دوباره رندر می‌شود.
 * مشتق‌ها ( فیلتر و مرتب‌سازی ) را داخل کامپوننت با useMemo بسازید: getSnapshot
 * باید مقدار یکسان برگرداند وگرنه React در حلقه‌ی بی‌پایان می‌افتد.
 */
export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState)
}

function scheduleSave(): void {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => void persist(), 400)
}

async function persist(): Promise<void> {
  const json = JSON.stringify(state)
  saveBackup(json)
  try {
    await saveState(json)
  } catch (e) {
    console.error('ذخیره در IndexedDB شکست خورد', e)
  }
}

/** خواندن داده‌ی ذخیره‌شده؛ فقط یک بار و در شروع برنامه */
export async function initStore(): Promise<void> {
  if (loaded) return
  let json: string | undefined
  try {
    json = await loadState()
  } catch (e) {
    console.error('خواندن از IndexedDB شکست خورد', e)
  }
  // مهاجرت یک‌باره از دیتابیس قدیمی « yadsar » اگر دیتابیس جدید خالی بود
  if (!json) {
    try {
      json = await migrateLegacyState()
    } catch (e) {
      console.error('مهاجرت داده‌ی قدیمی شکست خورد', e)
    }
  }
  if (!json) json = readBackup() ?? undefined
  if (json) {
    try {
      state = normalize(JSON.parse(json))
    } catch (e) {
      console.error('داده‌ی ذخیره‌شده خراب بود', e)
    }
  }
  loaded = true
  emit()
}

/** برای پشتیبان‌گیری */
export function exportJson(): string {
  return JSON.stringify(state)
}

export function isLoaded(): boolean {
  return loaded
}
