// ─── یادآور داخل اپ ( وقتی اپ باز است یا مرورگر در پس‌زمینه زنده است ) ────────────
// هر موعد فقط یک بار اطلاع داده می‌شود؛ رکوردش در localStorage است.

import { dateFromISO, isoFromDate } from './jalali'
import { dailyTarget, isScheduled, todayCount } from './habitCore'
import type { AppState } from './types'

const SENT_KEY = 'cheshmak:reminders:sent'
/** یادآورهایی که بیشتر از ۱۲ ساعت از موعدشان گذشته هنگام باز شدن اپ مزاحم نمی‌شوند */
const MAX_LATE_MS = 12 * 60 * 60_000

export interface Due {
  /** یکتا برای هر « تسک + موعد » تا تکرار نشود */
  key: string
  title: string
  body: string
  at: number
}

let timer: ReturnType<typeof setInterval> | undefined

export function canNotify(): boolean {
  return typeof Notification !== 'undefined'
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return canNotify() ? Notification.permission : 'unsupported'
}

export async function requestNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!canNotify()) return 'unsupported'
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

/** ساعت « HH:MM » روی یک تاریخ جلالی → زمان محلی */
export function localTime(iso: string, hhmm: string): Date {
  const d = dateFromISO(iso)
  const [h, m] = hhmm.split(':').map(Number)
  d.setHours(h || 0, m || 0, 0, 0)
  return d
}

/** تا یک دقیقه بعد از موعد را هم « اکنون » حساب می‌کنیم تا چیزی از دست نرود */
const SOON_MS = 60_000

/** یادآورهایی که اکنون باید نشان داده شوند، از قدیم به جدید */
export function dueNow(state: AppState, now = new Date()): Due[] {
  // « امروز » از همان now حساب می‌شود، نه ساعت واقعی سیستم، تا تست‌ها به تاریخ وابسته نباشند
  const today = isoFromDate(now)
  const nowMs = now.getTime()
  const earliest = nowMs - MAX_LATE_MS
  const inWindow = (at: number) => at <= nowMs + SOON_MS && at >= earliest
  const out: Due[] = []

  for (const t of state.tasks) {
    if (t.deleted || t.done || !t.dueDate || !t.dueTime) continue
    const at = localTime(t.dueDate, t.dueTime).getTime()
    // فقط موعد امروز؛ عقب‌افتاده‌های قبلی در صفحه‌ی « امروز » دیده می‌شوند
    if (t.dueDate === today && inWindow(at)) {
      out.push({ key: `task:${t.id}:${t.dueDate}`, title: t.title, body: 'موعد این تسک رسیده است', at })
    }
  }

  for (const h of state.habits) {
    if (h.deleted || h.archived || !h.reminderTime) continue
    // عادتِ شروع‌نشده یا تمام‌شده یادآور ندارد
    if (h.startDate && today < h.startDate) continue
    if (h.endDate && today > h.endDate) continue
    // امروز جزو روزهای برنامه‌ی عادت نیست؟ یادآور لازم نیست
    if (!isScheduled(h, today)) continue
    // اگر امروز به هدف روزانه رسیده، یادآور لازم نیست
    const count = todayCount(h, state.habitChecks[h.id], state.habitEvents[h.id], today)
    if (count >= dailyTarget(h)) continue
    const at = localTime(today, h.reminderTime).getTime()
    if (inWindow(at)) {
      out.push({ key: `habit:${h.id}:${today}`, title: h.name, body: 'امروز این عادت را انجام دادی؟', at })
    }
  }

  return out.sort((a, b) => a.at - b.at)
}

function readSent(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]'))
  } catch {
    return new Set()
  }
}

function writeSent(sent: Set<string>): void {
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify([...sent].slice(-500)))
  } catch {
    /* حافظه در دسترس نیست */
  }
}

/** یک دور بررسی؛ فقط موعدی که قبلاً اطلاع داده نشده را نشان می‌دهد */
export function checkOnce(state: AppState, now = new Date()): Due[] {
  if (!canNotify() || Notification.permission !== 'granted') return []
  const sent = readSent()
  const fresh = dueNow(state, now).filter((d) => !sent.has(d.key))
  if (!fresh.length) return []
  for (const d of fresh) {
    try {
      const n = new Notification(d.title, { body: d.body, tag: d.key, lang: 'fa', dir: 'rtl' })
      n.onclick = () => {
        window.focus()
        n.close()
      }
    } catch {
      /* برخی مرورگرها در حالت آفلاین Notification نمی‌سازند */
    }
    sent.add(d.key)
  }
  writeSent(sent)
  return fresh
}

/** بررسی دوره‌ای هر ۳۰ ثانیه */
export function startReminders(getState: () => AppState): () => void {
  if (timer) clearInterval(timer)
  timer = setInterval(() => checkOnce(getState()), 30_000)
  return () => {
    clearInterval(timer)
    timer = undefined
  }
}
