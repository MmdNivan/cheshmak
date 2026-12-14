// ─── سرویس هماهنگی یادآورها ( مستقل از Web Notification / Capacitor ) ─────────
// هر موعد فقط یک بار اطلاع داده می‌شود؛ کلیدهای ارسال‌شده در ConfigStore می‌مانند.

import type { LifecyclePort } from '../core/ports/lifecycle'
import type { LoggerPort } from '../core/ports/logger'
import type { NotificationPort, ReminderItem } from '../core/ports/notifications'
import type { ConfigStore } from '../core/ports/storage'

const SENT_KEY = 'cheshmak:reminders:sent'
const MAX_SENT_HISTORY = 500

export interface ReminderService {
  /** یک دور بررسی و ارسال یادآورهای جدید */
  checkOnce(now?: Date): ReminderItem[]
  /** شروع بررسی دوره‌ای هنگام باز بودن اپ + بررسی هنگام بازگشت به پیش‌زمینه */
  start(): () => void
}

export interface ReminderServiceDeps<TState> {
  getState(): TState
  subscribeState(listener: () => void): () => void
  collectDue(state: TState, now?: Date): ReminderItem[]
  notifications: NotificationPort
  config: ConfigStore
  lifecycle: LifecyclePort
  logger?: LoggerPort
  intervalMs?: number
}

export function createReminderService<TState>(deps: ReminderServiceDeps<TState>): ReminderService {
  const intervalMs = deps.intervalMs ?? 30_000

  function readSent(): Set<string> {
    try {
      return new Set(JSON.parse(deps.config.get(SENT_KEY) ?? '[]'))
    } catch {
      return new Set()
    }
  }

  function writeSent(sent: Set<string>): void {
    try {
      deps.config.set(SENT_KEY, JSON.stringify([...sent].slice(-MAX_SENT_HISTORY)))
    } catch (e) {
      deps.logger?.warn('ذخیره‌ی تاریخچه‌ی یادآورها شکست خورد', e)
    }
  }

  function checkOnce(now?: Date): ReminderItem[] {
    if (!deps.notifications.canNotify() || deps.notifications.permission() !== 'granted') return []
    const sent = readSent()
    const fresh = deps.collectDue(deps.getState(), now).filter((d) => !sent.has(d.key))
    if (!fresh.length) return []
    for (const item of fresh) {
      try {
        deps.notifications.show(item)
      } catch (e) {
        deps.logger?.warn('نمایش یادآور شکست خورد', e)
      }
      sent.add(item.key)
    }
    writeSent(sent)
    return fresh
  }

  return {
    checkOnce,

    start() {
      let timer: ReturnType<typeof setInterval> | undefined = setInterval(() => checkOnce(), intervalMs)
      // وقتی state عوض شد (مثلاً سینک آمد یا کاربر تسک ساخت) یک بررسی سبک انجام می‌شود
      const unsubState = deps.subscribeState(() => checkOnce())
      const unsubFg = deps.lifecycle.onForeground(() => checkOnce())
      return () => {
        clearInterval(timer)
        timer = undefined
        unsubState()
        unsubFg()
      }
    },
  }
}
