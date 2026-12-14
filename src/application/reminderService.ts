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
  checkOnce(now?: Date): Promise<ReminderItem[]>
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

  async function readSent(): Promise<Set<string>> {
    try {
      const raw = await deps.config.get(SENT_KEY)
      return new Set(raw ? (JSON.parse(raw) as string[]) : [])
    } catch {
      return new Set()
    }
  }

  async function writeSent(sent: Set<string>): Promise<void> {
    try {
      await deps.config.set(SENT_KEY, JSON.stringify([...sent].slice(-MAX_SENT_HISTORY)))
    } catch (e) {
      deps.logger?.warn('ذخیره‌ی تاریخچه‌ی یادآورها شکست خورد', e)
    }
  }

  async function checkOnce(now?: Date): Promise<ReminderItem[]> {
    if (!deps.notifications.canNotify()) return []
    if ((await deps.notifications.permission()) !== 'granted') return []
    const sent = await readSent()
    const fresh = deps.collectDue(deps.getState(), now).filter((d) => !sent.has(d.key))
    if (!fresh.length) return []
    const delivered: ReminderItem[] = []
    for (const item of fresh) {
      try {
        await deps.notifications.show(item)
        sent.add(item.key)
        delivered.push(item)
      } catch (e) {
        deps.logger?.warn('نمایش یادآور شکست خورد', e)
      }
    }
    if (delivered.length > 0) await writeSent(sent)
    return delivered
  }

  return {
    checkOnce,

    start() {
      let timer: ReturnType<typeof setInterval> | undefined = setInterval(() => {
        void checkOnce()
      }, intervalMs)
      // وقتی state عوض شد (مثلاً سینک آمد یا کاربر تسک ساخت) یک بررسی سبک انجام می‌شود
      const unsubState = deps.subscribeState(() => {
        void checkOnce()
      })
      const unsubFg = deps.lifecycle.onForeground(() => {
        void checkOnce()
      })
      return () => {
        clearInterval(timer)
        timer = undefined
        unsubState()
        unsubFg()
      }
    },
  }
}
