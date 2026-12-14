import { Cake, CalendarClock, Flag, Gift, Heart, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { appRuntime } from '../../../app/bootstrap'
import { useToday } from '../../../app/state/hooks'
import { formatDate } from '../../../core/format'
import { type ISODate } from '../../../core/jalali'
import { DatePick } from '../../../shared/ui/DatePick'
import { Sheet } from '../../../shared/ui/Sheet'
import type { EventView } from '../domain/eventLogic'
import type { AppEvent, EventType } from '../domain/types'

/** آیکون هر نوع رویداد */
export const EVENT_ICONS: Record<EventType, typeof Cake> = {
  birthday: Cake,
  anniversary: Heart,
  countdown: CalendarClock,
  other: Flag,
}

/** برچسب فارسی هر نوع */
export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  birthday: 'تولد',
  anniversary: 'سالگرد',
  countdown: 'روزشمار',
  other: 'دیگر',
}

const EVENT_TYPES: EventType[] = ['birthday', 'anniversary', 'countdown', 'other']

/** متن زمان رویداد؛ « امروز »، « فردا »، « n روز مانده » یا « گذشت » */
export function eventWhen(v: EventView): string {
  if (v.past) return 'گذشت'
  if (v.daysUntil === 0) return 'امروز'
  if (v.daysUntil === 1) return 'فردا'
  return `${v.daysUntil} روز مانده`
}

/** بازه‌ی سال در فرم رویداد؛ از تاریخ تولد تا رویدادهای دور */
const EVENT_YEARS = Array.from({ length: 101 }, (_, i) => 1320 + i)

/**
 * برچسب سال در سمت چپ ردیف. « سالگی » فقط برای تولد؛ بقیه‌ی رویدادها « n سال ».
 * سال اول ( years = 0 ) برچسبی ندارد.
 */
export function eventYearsLabel(v: EventView): string {
  if (v.years === 0) return ''
  return v.event.type === 'birthday' ? `${v.years} سالگی` : `${v.years} سال`
}

interface RowProps {
  view: EventView
  /** برای نمایش سال فقط وقتی با امسال فرق دارد */
  today: ISODate
  onEdit: (id: string) => void
}

export function EventRow({ view, today, onEdit }: RowProps) {
  const { event: e, date } = view
  const Icon = EVENT_ICONS[e.type ?? 'other']
  return (
    <div className={`occasion${view.past ? ' past' : ''}`}>
      <span className="occasion-icon"><Icon size={16} /></span>
      <button type="button" className="occasion-main" onClick={() => onEdit(e.id)} aria-label={`ویرایش ${e.title}`}>
        <span className="occasion-title">{e.title}</span>
        <span className="occasion-when">{eventWhen(view)} · {formatDate(date, date.slice(0, 4) !== today.slice(0, 4))}</span>
      </button>
      <span className="occasion-years">{eventYearsLabel(view)}</span>
    </div>
  )
}

interface SheetProps {
  event: AppEvent
  onClose: () => void
}

/** ویرایش رویداد؛ ساخت با dispatch مستقیم در صفحه انجام می‌شود */
export function EventSheet({ event, onClose }: SheetProps) {
  const patch = (p: Partial<AppEvent>) => appRuntime.dispatch({ type: 'updateEvent', id: event.id, patch: p })
  return (
    <Sheet title="ویرایش رویداد" onClose={onClose}>
      <input className="field" value={event.title} placeholder="عنوان" onChange={(e) => patch({ title: e.target.value })} />
      <label>نوع</label>
      <div className="seg">
        {EVENT_TYPES.map((t) => {
          const Icon = EVENT_ICONS[t]
          return (
            <button key={t} type="button" className={(event.type ?? 'other') === t ? 'on' : ''} onClick={() => patch({ type: t })}>
              <Icon size={13} /> {EVENT_TYPE_LABEL[t]}
            </button>
          )
        })}
      </div>
      <label>تاریخ</label>
      <DatePick value={event.date} onChange={(date) => patch({ date })} years={EVENT_YEARS} />
      <label>تکرار</label>
      <div className="seg">
        <button type="button" className={event.repeatYear ? 'on' : ''} onClick={() => patch({ repeatYear: true })}>هر سال</button>
        <button type="button" className={!event.repeatYear ? 'on' : ''} onClick={() => patch({ repeatYear: false })}>فقط این بار</button>
      </div>
      <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn danger" onClick={() => { appRuntime.dispatch({ type: 'deleteEvent', id: event.id }); onClose() }}><Trash2 size={16} /> حذف رویداد</button>
      </div>
    </Sheet>
  )
}

interface QuickProps {
  /** نوع پیش‌فرض فرم؛ تب رویدادها با انتخاب کاربر عوضش می‌کند */
  defaultType?: EventType
  /** نمایش انتخاب‌گر نوع */
  withType?: boolean
  onAdded?: () => void
}

/** افزودن سریع رویداد: عنوان + نوع + روز/ماه/سال + تکرار سالانه */
export function QuickEvent({ defaultType = 'birthday', withType = true, onAdded }: QuickProps) {
  const today = useToday()
  const [title, setTitle] = useState('')
  const [type, setType] = useState<EventType>(defaultType)
  const [date, setDate] = useState<ISODate>(today)
  const [yearly, setYearly] = useState(true)
  const [note, setNote] = useState('')

  const add = () => {
    if (!title.trim()) return
    appRuntime.dispatch({ type: 'addEvent', title, date, repeatYear: yearly, eventType: type, note: note.trim() || undefined })
    setTitle('')
    setNote('')
    onAdded?.()
  }

  return (
    <div className="card quick occasion-form">
      <input className="field" placeholder="مناسبت… ( تولد، سالگرد )" value={title}
        onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
      {withType && (
        <div className="seg">
          {EVENT_TYPES.map((t) => {
            const Icon = EVENT_ICONS[t]
            return (
              <button key={t} type="button" className={type === t ? 'on' : ''} onClick={() => setType(t)}>
                <Icon size={13} /> {EVENT_TYPE_LABEL[t]}
              </button>
            )
          })}
        </div>
      )}
      <DatePick value={date} onChange={setDate} years={EVENT_YEARS} />
      <input className="field" placeholder="یادداشت ( اختیاری )" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="quick-row">
        <button type="button" className={`chip${yearly ? ' on' : ''}`} onClick={() => setYearly(!yearly)}>هر سال</button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn primary" onClick={add} disabled={!title.trim()}><Gift size={16} /> افزودن</button>
      </div>
    </div>
  )
}
