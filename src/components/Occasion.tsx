import { Cake, CalendarClock, Flag, Heart, Gift, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from './Sheet'
import { DatePick } from './DatePick'
import { dispatch } from '../lib/appStore'
import { formatDate } from '../lib/format'
import { todayISO, type ISODate } from '../lib/jalali'
import type { OccasionView } from '../lib/occasions'
import type { Occasion, OccasionType } from '../lib/types'

/** آیکون هر نوع مناسبت */
export const OCCASION_ICONS: Record<OccasionType, typeof Cake> = {
  birthday: Cake,
  anniversary: Heart,
  countdown: CalendarClock,
  other: Flag,
}

/** برچسب فارسی هر نوع */
export const OCCASION_TYPE_LABEL: Record<OccasionType, string> = {
  birthday: 'تولد',
  anniversary: 'سالگرد',
  countdown: 'روزشمار',
  other: 'دیگر',
}

const OCCASION_TYPES: OccasionType[] = ['birthday', 'anniversary', 'countdown', 'other']

/** متن زمان مناسبت؛ « امروز »، « فردا »، « n روز مانده » یا « گذشت » */
export function occasionWhen(v: OccasionView): string {
  if (v.past) return 'گذشت'
  if (v.daysUntil === 0) return 'امروز'
  if (v.daysUntil === 1) return 'فردا'
  return `${v.daysUntil} روز مانده`
}

/** بازه‌ی سال در فرم مناسبت؛ از تاریخ تولد تا رویدادهای دور */
const OCCASION_YEARS = Array.from({ length: 101 }, (_, i) => 1320 + i)

/**
 * برچسب سال در سمت چپ ردیف. « سالگی » فقط برای تولد؛ بقیه‌ی مناسبت‌ها « n سال ».
 * سال اول ( years = 0 ) برچسبی ندارد.
 */
export function occasionYearsLabel(v: OccasionView): string {
  if (v.years === 0) return ''
  return v.occasion.type === 'birthday' ? `${v.years} سالگی` : `${v.years} سال`
}

interface RowProps {
  view: OccasionView
  /** برای نمایش سال فقط وقتی با امسال فرق دارد */
  today: ISODate
  onEdit: (id: string) => void
}

export function OccasionRow({ view, today, onEdit }: RowProps) {
  const { occasion: o, date } = view
  const Icon = OCCASION_ICONS[o.type ?? 'other']
  return (
    <div className={`occasion${view.past ? ' past' : ''}`}>
      <span className="occasion-icon"><Icon size={16} /></span>
      <button type="button" className="occasion-main" onClick={() => onEdit(o.id)} aria-label={`ویرایش ${o.title}`}>
        <span className="occasion-title">{o.title}</span>
        <span className="occasion-when">{occasionWhen(view)} · {formatDate(date, date.slice(0, 4) !== today.slice(0, 4))}</span>
      </button>
      <span className="occasion-years">{occasionYearsLabel(view)}</span>
    </div>
  )
}

interface SheetProps {
  occasion: Occasion
  onClose: () => void
}

/** ویرایش مناسبت؛ ساخت با dispatch مستقیم در صفحه انجام می‌شود */
export function OccasionSheet({ occasion, onClose }: SheetProps) {
  const patch = (p: Partial<Occasion>) => dispatch({ type: 'updateOccasion', id: occasion.id, patch: p })
  return (
    <Sheet title="ویرایش مناسبت" onClose={onClose}>
      <input className="field" value={occasion.title} placeholder="عنوان" onChange={(e) => patch({ title: e.target.value })} />
      <label>نوع</label>
      <div className="seg">
        {OCCASION_TYPES.map((t) => {
          const Icon = OCCASION_ICONS[t]
          return (
            <button key={t} type="button" className={(occasion.type ?? 'other') === t ? 'on' : ''} onClick={() => patch({ type: t })}>
              <Icon size={13} /> {OCCASION_TYPE_LABEL[t]}
            </button>
          )
        })}
      </div>
      <label>تاریخ</label>
      <DatePick value={occasion.date} onChange={(date) => patch({ date })} years={OCCASION_YEARS} />
      <label>تکرار</label>
      <div className="seg">
        <button type="button" className={occasion.repeatYear ? 'on' : ''} onClick={() => patch({ repeatYear: true })}>هر سال</button>
        <button type="button" className={!occasion.repeatYear ? 'on' : ''} onClick={() => patch({ repeatYear: false })}>فقط این بار</button>
      </div>
      <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn danger" onClick={() => { dispatch({ type: 'deleteOccasion', id: occasion.id }); onClose() }}><Trash2 size={16} /> حذف مناسبت</button>
      </div>
    </Sheet>
  )
}

interface QuickProps {
  /** نوع پیش‌فرض فرم؛ تب مناسبت‌ها با انتخاب کاربر عوضش می‌کند */
  defaultType?: OccasionType
  /** نمایش انتخاب‌گر نوع؛ در « امروز » ساده نگه داشته می‌شود */
  withType?: boolean
  onAdded?: () => void
}

/** افزودن سریع مناسبت: عنوان + نوع + روز/ماه/سال + تکرار سالانه */
export function QuickOccasion({ defaultType = 'birthday', withType = true, onAdded }: QuickProps) {
  const today = todayISO()
  const [title, setTitle] = useState('')
  const [type, setType] = useState<OccasionType>(defaultType)
  const [date, setDate] = useState<ISODate>(today)
  const [yearly, setYearly] = useState(true)
  const [note, setNote] = useState('')

  const add = () => {
    if (!title.trim()) return
    dispatch({ type: 'addOccasion', title, date, repeatYear: yearly, occasionType: type, note: note.trim() || undefined })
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
          {OCCASION_TYPES.map((t) => {
            const Icon = OCCASION_ICONS[t]
            return (
              <button key={t} type="button" className={type === t ? 'on' : ''} onClick={() => setType(t)}>
                <Icon size={13} /> {OCCASION_TYPE_LABEL[t]}
              </button>
            )
          })}
        </div>
      )}
      <DatePick value={date} onChange={setDate} years={OCCASION_YEARS} />
      <input className="field" placeholder="یادداشت ( اختیاری )" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="quick-row">
        <button type="button" className={`chip${yearly ? ' on' : ''}`} onClick={() => setYearly(!yearly)}>هر سال</button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn primary" onClick={add} disabled={!title.trim()}><Gift size={16} /> افزودن</button>
      </div>
    </div>
  )
}
