// ─── سرویس هماهنگی یادآورها ( مستقل از Web Notification / Capacitor ) ─────────
// دو مسیر کاملاً مشخص دارد:
// 1) وب ( supportsScheduling = false ): بررسی دوره‌ای dueNow و نمایش با show()
// 2) اندروید ( supportsScheduling = true ): همگام‌سازی idempotent یادآورهای ۷ روز آینده
//    با شناسه‌ی عددی مثبت ۳۱ بیتی و قطعی، تشخیص ویرایش، و لغو امن موارد قدیمی.

import type { LifecyclePort } from '../core/ports/lifecycle'
import type { LoggerPort } from '../core/ports/logger'
import type { NotificationPort, ReminderItem, ScheduledReminder } from '../core/ports/notifications'
import type { ConfigStore } from '../core/ports/storage'

const SENT_KEY = 'cheshmak:reminders:sent'
const SCHEDULED_KEY = 'cheshmak:reminders:scheduled'
const MAX_SENT_HISTORY = 500
const MIN_NATIVE_ID = 1
const MAX_NATIVE_ID = 0x7fffffff // حداکثر int مثبت ۳۱ بیتی برای Android PendingIntent

/** هش قطعی FNV-1a روی کلید منطقی در بازه‌ی ۱..۲^۳۱-۱ ( بدون random و بدون شمارنده‌ی حافظه‌ای ) */
export function hashReminderKey(key: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return ((h >>> 0) % MAX_NATIVE_ID) + MIN_NATIVE_ID
}

/**
 * تخصیص شناسه‌ی عددی ۳۱ بیتی پایدار به کلیدهای منطقی با مدیریت قطعی برخوردها ( linear probing ).
 * ورودی به ترتیب کلید مرتب می‌شود تا نتیجه مستقل از ترتیب آرایه باشد.
 */
export function assignStableIds(
  items: readonly ReminderItem[],
  hashFn: (key: string) => number = hashReminderKey,
): ScheduledReminder[] {
  const sorted = [...items].sort((a, b) => a.key.localeCompare(b.key))
  const used = new Set<number>()
  return sorted.map((item) => {
    let id = hashFn(item.key)
    while (used.has(id)) {
      id = id >= MAX_NATIVE_ID ? MIN_NATIVE_ID : id + 1
    }
    used.add(id)
    return { ...item, id }
  })
}

interface StoredScheduleEntry {
  id: number
  sig: string
}

function signatureOf(item: ReminderItem): string {
  return `${item.at}|${item.title}|${item.body}`
}

/** نتیجه‌ی خواندن نقشه‌ی زمان‌بندی: خطای ذخیره‌سازی با «نقشه‌ی خالی» یکی گرفته نمی‌شود */
type ScheduledMapResult = { ok: true; map: Record<string, StoredScheduleEntry> } | { ok: false }

async function readScheduledMap(config: ConfigStore): Promise<ScheduledMapResult> {
  let raw: string | null
  try {
    raw = await config.get(SCHEDULED_KEY)
  } catch {
    // نمی‌دانیم چه چیزی زمان‌بندی شده؛ فراخواننده این دور را متوقف می‌کند
    return { ok: false }
  }
  if (!raw) return { ok: true, map: {} }
  try {
    const parsed = JSON.parse(raw) as Record<string, StoredScheduleEntry>
    return { ok: true, map: parsed && typeof parsed === 'object' ? parsed : {} }
  } catch {
    // JSON خراب: داده‌ی از دست رفته‌ی خودمان، مثل نقشه‌ی خالی رفتار می‌شود
    return { ok: true, map: {} }
  }
}

async function writeScheduledMap(
  config: ConfigStore,
  map: Record<string, StoredScheduleEntry>,
): Promise<void> {
  await config.set(SCHEDULED_KEY, JSON.stringify(map))
}

export interface ReminderService {
  /** یک دور بررسی و ارسال یادآورهای جدید ( مسیر وب / بدون زمان‌بندی سیستم‌عامل ) */
  checkOnce(now?: Date): Promise<ReminderItem[]>
  /** همگام‌سازی idempotent یادآورهای پیش‌رو با سیستم‌عامل ( مسیر اندروید ) */
  reconcile(now?: Date): Promise<ScheduledReminder[]>
  /** شروع بررسی دوره‌ای + واکنش به تغییر state و بازگشت به پیش‌زمینه */
  start(): () => void
}

export interface ReminderServiceDeps<TState> {
  getState(): TState
  subscribeState(listener: () => void): () => void
  collectDue(state: TState, now?: Date): ReminderItem[]
  /** جمع‌آوری یادآورهای پیش‌رو ( پیش‌فرض: خالی؛ در اپ از upcoming با بازه‌ی ۷ روزه تغذیه می‌شود ) */
  collectUpcoming?(state: TState, now?: Date): ReminderItem[]
  notifications: NotificationPort
  config: ConfigStore
  lifecycle: LifecyclePort
  /** اشتراک تغییر ساعت/روز/timezone ( مثل todayStore ) برای همگام‌سازی فوری یادآورها */
  subscribeClock?: (listener: () => void) => () => void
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

  /** لغو امن؛ false یعنی لغو شکست خورد و فراخواننده باید شناسه را برای تلاش بعدی نگه دارد */
  async function safeCancel(id: number): Promise<boolean> {
    try {
      await deps.notifications.cancel(id)
      return true
    } catch (e) {
      deps.logger?.warn('لغو یادآور زمان‌بندی‌شده شکست خورد', e)
      return false
    }
  }

  async function reconcile(now?: Date): Promise<ScheduledReminder[]> {
    if (!deps.notifications.supportsScheduling() || !deps.notifications.canNotify()) return []
    if ((await deps.notifications.permission()) !== 'granted') return []

    const desiredItems = deps.collectUpcoming ? deps.collectUpcoming(deps.getState(), now) : []
    const desired = assignStableIds(desiredItems)
    const scheduledState = await readScheduledMap(deps.config)
    // وضعیت قبلی قابل خواندن نیست: بدون دانستن اینکه چه چیزی در سیستم‌عامل هست، هیچ schedule/cancel
    // انجام نمی‌دهیم تا اعلان تکراری یا نقشه‌ی غلط ساخته نشود؛ دور بعدی دوباره تلاش می‌کند
    if (!scheduledState.ok) {
      deps.logger?.warn('خواندن وضعیت یادآورهای زمان‌بندی‌شده شکست خورد؛ این دور نادیده گرفته شد')
      return []
    }
    const prev = scheduledState.map

    const nextMap: Record<string, StoredScheduleEntry> = {}
    const desiredIds = new Set<number>()
    const scheduled: ScheduledReminder[] = []

    for (const item of desired) {
      const sig = signatureOf(item)
      const existing = prev[item.key]
      desiredIds.add(item.id)
      if (existing && existing.id === item.id && existing.sig === sig) {
        // بدون تغییر؛ دوباره زمان‌بندی نمی‌کنیم تا کاملاً idempotent بماند
        nextMap[item.key] = existing
        scheduled.push(item)
        continue
      }
      // اگر همان کلید قبلاً با ID یا زمان/عنوان دیگری ثبت شده، اول نسخه‌ی قبلی لغو می‌شود
      if (existing && existing.id !== item.id) {
        await safeCancel(existing.id)
      }
      try {
        await deps.notifications.schedule(item)
        nextMap[item.key] = { id: item.id, sig }
        scheduled.push(item)
      } catch (e) {
        deps.logger?.warn('زمان‌بندی یادآور شکست خورد', e)
      }
    }

    // لغو یادآورهای قدیمی یا نامعتبر دیگر در لیست مطلوب نیستند.
    // اگر لغو شکست بخورد، entry در نقشه می‌ماند تا دور بعد دوباره لغو شود؛ وگرنه اعلان یتیم می‌شد.
    const keptForRetry = new Set<number>()
    for (const [key, entry] of Object.entries(prev)) {
      if (key in nextMap || desiredIds.has(entry.id)) continue
      if (await safeCancel(entry.id)) continue
      nextMap[key] = entry
      keptForRetry.add(entry.id)
    }

    // پاک‌سازی شناسه‌های یتیم سیستم‌عامل که در نقشه‌ی قبلی ما نبودند
    // ( شناسه‌هایی که لغوشان شکست خورد هم یتیم‌اند و اینجا شانس دومی برای پاک شدن دارند )
    if (deps.notifications.getPendingIds) {
      try {
        const osPending = await deps.notifications.getPendingIds()
        const activeIds = new Set(
          Object.values(nextMap).filter((e) => !keptForRetry.has(e.id)).map((e) => e.id),
        )
        for (const id of osPending) {
          if (!activeIds.has(id)) await safeCancel(id)
        }
      } catch (e) {
        deps.logger?.warn('خواندن فهرست یادآورهای سیستمی شکست خورد', e)
      }
    }

    try {
      await writeScheduledMap(deps.config, nextMap)
    } catch (e) {
      deps.logger?.warn('ذخیره‌ی وضعیت یادآورهای زمان‌بندی‌شده شکست خورد', e)
    }

    // فقط چیزهایی که واقعاً در سیستم‌عامل ثبت‌اند ( یا قبلاً ثبت شده و بی‌تغییر مانده‌اند )
    return scheduled
  }

  return {
    checkOnce,
    reconcile,

    start() {
      let queue: Promise<void> = Promise.resolve()
      const runCycle = () => {
        queue = queue
          .then(async () => {
            if (deps.notifications.supportsScheduling()) {
              await reconcile()
            } else {
              await checkOnce()
            }
          })
          .catch((e) => {
            deps.logger?.warn('دور بررسی یادآورها شکست خورد', e)
          })
      }

      const timer: ReturnType<typeof setInterval> | undefined = setInterval(runCycle, intervalMs)
      const unsubState = deps.subscribeState(runCycle)
      const unsubFg = deps.lifecycle.onForeground(runCycle)
      const unsubClock = deps.subscribeClock ? deps.subscribeClock(runCycle) : () => {}
      return () => {
        clearInterval(timer)
        unsubState()
        unsubFg()
        unsubClock()
      }
    },
  }
}
