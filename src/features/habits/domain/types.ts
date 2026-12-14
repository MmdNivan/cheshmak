// ─── مدل دامنه‌ی عادت‌ها ───────────────────────────────────────────────────────

import { now } from '../../../core/clock'
import type { ISODate } from '../../../core/jalali'
import { uid } from '../../../core/uid'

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
  /** فقط برای سازگاری خواندن داده‌های قدیمی؛ در نسخه‌ی ۲ حذف واقعی با tombstone انجام می‌شود */
  deleted?: boolean
}

/**
 * تیک‌های عادت: تاریخ جلالی → لحظه‌ی آخرین تیک ( میلی‌ثانیه ).
 * برای عادت‌های عادی ( یک بار در روز ) استفاده می‌شود.
 */
export type HabitChecks = Record<string, number>

/**
 * ضربه‌های عادت‌های چند بار در روز: habitId → تاریخ → رویدادها.
 * هر ضربه یک رویداد مستقل است تا در همگام‌سازی هیچ ضربه‌ای گم نشود.
 */
export type HabitEvents = Record<string, { at: number; delta: 1 | -1 }[]>

export interface HabitsState {
  habits: Habit[]
  /** habitId → تاریخ جلالی → لحظه‌ی تیک */
  habitChecks: Record<string, HabitChecks>
  /** habitId → تاریخ → رویدادهای { لحظه، 1 یا −1 } */
  habitEvents: Record<string, HabitEvents>
  /** habitId → تاریخ → لحظه‌ی برداشتن تیک */
  habitUndone: Record<string, HabitChecks>
}

export type HabitsAction =
  | {
    type: 'addHabit'
    name: string
    color: string
    targetPerWeek: number
    reminderTime?: string
    perDay?: number
    startDate?: string
    endDate?: string
    weekdays?: number[]
  }
  | { type: 'updateHabit'; id: string; patch: Partial<Habit> }
  | { type: 'deleteHabit'; id: string }
  | { type: 'toggleHabit'; id: string; day: ISODate }
  | { type: 'logHabit'; id: string; day: ISODate; delta: 1 | -1 }

export function makeHabit(fields: Partial<Habit> = {}): Habit {
  const t = now()
  return {
    id: uid(),
    name: '',
    color: '#0090ff',
    targetPerWeek: 7,
    archived: false,
    createdAt: t,
    updatedAt: t,
    deleted: false,
    ...fields,
  }
}

export function initialHabitsState(): HabitsState {
  return {
    habits: [],
    habitChecks: {},
    habitEvents: {},
    habitUndone: {},
  }
}
