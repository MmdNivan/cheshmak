// ─── مدل دامنه‌ی رویدادها ──────────────────────────────────────────────────────

import { now } from '../../../core/clock'
import { uid } from '../../../core/uid'
import type { ISODate } from '../../../core/jalali'

/** نوع رویداد: آیکون و برچسبش از همین‌جا می‌آید */
export type EventType = 'birthday' | 'anniversary' | 'countdown' | 'other'

/**
 * رویداد / مناسبت: در یک روز مشخص رخ می‌دهد و معمولاً هر سال تکرار می‌شود.
 * روز نمایش از date و « امروز » حساب می‌شود، پس با گذشت روز رکورد تغییر نمی‌کند.
 */
export interface AppEvent {
  id: string
  title: string
  /** 'YYYY-MM-DD' جلالی؛ روز اصلی رویداد */
  date: ISODate
  /** هر سال در همان روز تکرار شود */
  repeatYear: boolean
  /** تولد، سالگرد، روزشمار یا دیگر؛ نسخه‌های قدیمی undefined دارند و « دیگر » می‌آیند */
  type?: EventType
  note?: string
  createdAt: number
  updatedAt: number
  /** فقط برای سازگاری خواندن داده‌های قدیمی؛ در نسخه‌ی ۲ حذف واقعی با tombstone انجام می‌شود */
  deleted?: boolean
}

export interface EventsState {
  events: AppEvent[]
}

export type EventsAction =
  | { type: 'addEvent'; title: string; date: ISODate; repeatYear: boolean; eventType?: EventType; note?: string }
  | { type: 'updateEvent'; id: string; patch: Partial<AppEvent> }
  | { type: 'deleteEvent'; id: string }

export function makeEvent(fields: Partial<AppEvent> = {}): AppEvent {
  const t = now()
  return {
    id: uid(),
    title: '',
    date: '1405-01-01',
    repeatYear: true,
    type: 'other',
    createdAt: t,
    updatedAt: t,
    deleted: false,
    ...fields,
  }
}

export function initialEventsState(): EventsState {
  return { events: [] }
}
