import { Cake, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from './Sheet'
import { DatePick } from './DatePick'
import { dispatch } from '../lib/appStore'
import { formatDate } from '../lib/format'
import { todayISO, type ISODate } from '../lib/jalali'
import type { OccasionView } from '../lib/occasions'
import type { Occasion } from '../lib/types'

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
  const birthday = /تولد/.test(v.occasion.title)
  return birthday ? `${v.years} سالگی` : `${v.years} سال`
}

interface RowProps {
  view: OccasionView
  /** برای نمایش سال فقط وقتی با امسال فرق دارد */
  today: ISODate
  onEdit: (id: string) => void
}

export function OccasionRow({ view, today, onEdit }: RowProps) {
  const { occasion: o, date } = view
  return (
    <div className={`occasion${view.past ? ' past' : ''}`}>
      <span className="occasion-icon"><Cake size={16} /></span>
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
  onAdded?: () => void
}

/** افزودن سریع مناسبت: عنوان + روز/ماه/سال + تکرار سالانه */
export function QuickOccasion({ onAdded }: QuickProps) {
  const today = todayISO()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState<ISODate>(today)
  const [yearly, setYearly] = useState(true)

  const add = () => {
    if (!title.trim()) return
    dispatch({ type: 'addOccasion', title, date, repeatYear: yearly })
    setTitle('')
    onAdded?.()
  }

  return (
    <div className="card quick occasion-form">
      <input className="field" placeholder="مناسبت… ( تولد، سالگرد )" value={title}
        onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
      <DatePick value={date} onChange={setDate} years={OCCASION_YEARS} />
      <div className="quick-row">
        <button type="button" className={`chip${yearly ? ' on' : ''}`} onClick={() => setYearly(!yearly)}>هر سال</button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn primary" onClick={add} disabled={!title.trim()}><Cake size={16} /> افزودن</button>
      </div>
    </div>
  )
}
