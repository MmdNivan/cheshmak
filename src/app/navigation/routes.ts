// ─── ناوبری تب‌ها ( هش URL + دکمه‌ی Back برای برگشت به « امروز » ) ────────────

import { Cake, CalendarDays, ListTodo, Settings as SettingsIcon, Sun, Target } from 'lucide-react'
import type { ComponentType } from 'react'
import { CalendarPage } from '../../features/calendar/CalendarPage'
import { EventsPage } from '../../features/events'
import { HabitsPage } from '../../features/habits'
import { SettingsPage } from '../../features/settings/SettingsPage'
import { ListsPage } from '../../features/tasks'
import { TodayPage } from '../../features/today/TodayPage'

export type Tab = 'today' | 'calendar' | 'lists' | 'habits' | 'events' | 'settings'

export const TABS: { id: Tab; label: string; Icon: typeof Sun; Page: ComponentType }[] = [
  { id: 'today', label: 'امروز', Icon: Sun, Page: TodayPage },
  { id: 'calendar', label: 'تقویم', Icon: CalendarDays, Page: CalendarPage },
  { id: 'lists', label: 'لیست‌ها', Icon: ListTodo, Page: ListsPage },
  { id: 'habits', label: 'عادت‌ها', Icon: Target, Page: HabitsPage },
  { id: 'events', label: 'رویدادها', Icon: Cake, Page: EventsPage },
  { id: 'settings', label: 'تنظیمات', Icon: SettingsIcon, Page: SettingsPage },
]

export function readHashTab(): Tab {
  const h = window.location.hash.replace('#/', '')
  if (h === 'occasions') return 'events'
  return (TABS.find((t) => t.id === h)?.id ?? 'today') as Tab
}

export function writeHashTab(tab: Tab): void {
  window.location.hash = `/${tab}`
}
