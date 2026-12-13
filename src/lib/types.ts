// ─── مدل داده‌ی مرکزی ─────────────────────────────────────────────────────────
// هر رکورد: id یکتا + updatedAt ( میلی‌ثانیه ) + deleted برای حذف نرم.
// این سه فیلد پایه‌ی همگام‌سازی «آخرین برنده» به تفکیک رکورد هستند.

import type { ISODate } from './jalali'

export type Priority = 0 | 1 | 2 | 3 // 0 = بدون اولویت، 3 = فوری

export interface List {
  id: string
  name: string
  color: string
  sortOrder: number
  createdAt: number
  updatedAt: number
  deleted: boolean
}

export type RepeatUnit = 'day' | 'week' | 'month' | 'year'

/** الگوی تکرار؛ با تاریخ جلالی تفسیر می‌شود تا «ماهانه» روی ۳۱ ماه درست بماند. */
export interface Recurrence {
  unit: RepeatUnit
  /** هر چند واحد یک‌بار؛ 1 = هر روز/هفته/… */
  interval: number
  /** فقط برای هفته: کدام روزهای هفته ( 0 = شنبه … 6 = جمعه ). خالی = بر اساس dueDate */
  weekdays?: number[]
  /** تاریخ پايان تكرار ( 'YYYY-MM-DD' جلالی )؛ اختیاری */
  until?: string
}

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Task {
  id: string
  title: string
  note?: string
  listId: string
  priority: Priority
  /** 'YYYY-MM-DD' جلالی */
  dueDate?: string
  /** 'HH:MM' به وقت محلی */
  dueTime?: string
  done: boolean
  completedAt?: number
  recurrence?: Recurrence
  /** تاریخ شروع تکرار؛ مبناى محاسبه‌ی « هر n روز/ماه ». با جلو رفتن تسک عوض نمی‌شود */
  recBase?: string
  subtasks: Subtask[]
  createdAt: number
  updatedAt: number
  deleted: boolean
}

export interface Habit {
  id: string
  name: string
  icon?: string
  color: string
  /**
   * هدف: اگر perDay تعریف شده باشد، عادت « چند بار در روز » است و targetPerWeek نادیده گرفته می‌شود.
   * در غیر این صورت targetPerWeek = چند روز در هفته هدف است ( 7 = هر روز ).
   */
  targetPerWeek: number
  /**
   * روزهای هفته‌ی برنامه ( 0 = شنبه … 6 = جمعه )؛ خالی یا undefined = هر روز.
   * با انتخاب روزها، targetPerWeek = تعداد همین روزها است.
   */
  weekdays?: number[]
  /** تعداد دفعات هدف در هر روز؛ undefined = عادت عادی ( یک تیک در روز ) */
  perDay?: number
  /** روز شروع ( 'YYYY-MM-DD' جلالی )؛ undefined = از روز ساخت */
  startDate?: string
  /** روز پایان ( جلالی )؛ undefined = دائمی؛ با پایان، عادت چالش محدود است */
  endDate?: string
  /** یادآور روزانه 'HH:MM' */
  reminderTime?: string
  archived: boolean
  createdAt: number
  updatedAt: number
  deleted: boolean
}

/** نوع مناسبت: آیکون و رنگش از همینجا می‌آید */
export type OccasionType = 'birthday' | 'anniversary' | 'countdown' | 'other'

/**
 * مناسبت: رویدادی که در یک روز مشخص رخ می‌دهد و معمولاً هر سال تکرار می‌شود.
 * روز نمایش از date و « امروز » حساب می‌شود ( occasions.ts )، پس با گذشت روز
 * رکورد تغییر نمی‌کند. بدون repeatYear مناسبت یک‌بار مصرف است.
 */
export interface Occasion {
  id: string
  title: string
  /** 'YYYY-MM-DD' جلالی؛ روز اصلی مناسبت */
  date: ISODate
  /** هر سال در همان روز تکرار شود */
  repeatYear: boolean
  /** تولد، سالگرد، روزشمار یا دیگر؛ نسخه‌های قدیمی undefined دارند و « دیگر » می‌آیند */
  type?: OccasionType
  note?: string
  createdAt: number
  updatedAt: number
  deleted: boolean
}

/**
 * تیک‌های عادت: تاریخ جلالی → لحظه‌ی آخرین تیک ( میلی‌ثانیه ).
 * برای عادت‌های عادی ( یک بار در روز ) استفاده می‌شود.
 */
export type HabitChecks = Record<string, number>

/**
 * ضربه‌های عادت‌های چند بار در روز: habitId → تاریخ → رویدادها.
 * هر ضربه یک رویداد مستقل است تا در همگام‌سازی هیچ ضربه‌ای گم نشود:
 * شمارش روز = +1 ها منهای 1- ها؛ اجتماع رویدادهای دو دستگاه، جمع درست را می‌دهد.
 */
export type HabitEvents = Record<string, { at: number; delta: 1 | -1 }[]>

export interface Settings {
  theme: 'light' | 'dark' | 'system'
  /** هفته از شنبه شروع می‌شود */
  weekStart: number
  /** نمایش تسک‌های تمام‌شده در نمای « امروز » */
  showCompletedToday: boolean
}

export interface AppState {
  schemaVersion: 1
  lists: List[]
  tasks: Task[]
  habits: Habit[]
  /** habitId → تیک‌های عادت: تاریخ جلالی → لحظه‌ی تیک */
  habitChecks: Record<string, HabitChecks>
  /**
   * ضربه‌های عادت‌های چند بار در روز: habitId → تاریخ → رویدادهای { لحظه، 1 یا −1 }.
   * رویدادی نگه داشته می‌شود تا در همگام‌سازی ضربه‌های هم‌زمان دو دستگاه جمع شوند، نه که یکی پاک شود.
   */
  habitEvents: Record<string, HabitEvents>
  /**
   * تیک‌هایی که برداشته شده‌اند: habitId → تاریخ → لحظه‌ی برداشتن.
   * لازم است تا در همگام‌سازی « برداشتن تیک » از « تیک قبلی » جلوتر باشد.
   */
  habitUndone: Record<string, HabitChecks>
  occasions: Occasion[]
  settings: Settings
}

// ─── ابزارها ─────────────────────────────────────────────────────────────────

export function uid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function now(): number {
  return Date.now()
}

export const PALETTE = [
  '#e5484d', '#f76b15', '#ffb224', '#46a758',
  '#0090ff', '#8e4ec6', '#e93d82', '#8d8d8d',
] as const

export function defaultSettings(): Settings {
  return { theme: 'system', weekStart: 0, showCompletedToday: true }
}

export function emptyState(): AppState {
  const t = now()
  const inbox: List = {
    id: 'inbox',
    name: 'پیش‌فرض',
    color: '#8d8d8d',
    sortOrder: 0,
    createdAt: t,
    updatedAt: t,
    deleted: false,
  }
  return {
    schemaVersion: 1,
    lists: [inbox],
    tasks: [],
    habits: [],
    habitChecks: {},
    habitEvents: {},
    habitUndone: {},
    occasions: [],
    settings: defaultSettings(),
  }
}
