// ─── مدل ریشه‌ی AppState ( ترکیب اسلایس‌های فیچرها + تنظیمات + همگام‌سازی ) ────

import type { TombstoneMap } from '../../core/sync'
import type { EventsAction, EventsState } from '../../features/events/domain'
import type { HabitsAction, HabitsState } from '../../features/habits/domain'
import type { TasksAction, TasksState } from '../../features/tasks/domain'

export interface Settings {
  theme: 'light' | 'dark' | 'system'
  /** هفته از شنبه شروع می‌شود */
  weekStart: number
  /** نمایش تسک‌های تمام‌شده در نمای « امروز » */
  showCompletedToday: boolean
}

export interface AppState extends TasksState, HabitsState, EventsState {
  schemaVersion: number
  /** سنگ‌قبرهای فشرده‌ی حذف‌ها ( کلید "<entity>:<id>" → زمان حذف ) */
  tombstones: TombstoneMap
  /** زمان آخرین «پاک کردن همه‌چیز» ( 0 = هرگز ) برای انتشار ریست بین دستگاه‌ها */
  resetAt: number
  settings: Settings
}

export type AppAction =
  | TasksAction
  | HabitsAction
  | EventsAction
  | { type: 'load'; state: AppState }
  | { type: 'reset' }
  | { type: 'setSettings'; patch: Partial<Settings> }

export function defaultSettings(): Settings {
  return { theme: 'system', weekStart: 0, showCompletedToday: true }
}
