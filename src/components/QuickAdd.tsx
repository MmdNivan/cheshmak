import { CalendarDays, Flag, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DatePick } from './DatePick'
import { dispatch, useAppState } from '../lib/appStore'
import { addDays, todayISO, type ISODate } from '../lib/jalali'
import { PRIORITY_LABEL } from '../lib/tasks'
import type { Priority } from '../lib/types'

const PRIORITIES: Priority[] = [0, 1, 2, 3]

/** رنگ پرچم هر اولویت؛ همان رنگ‌های .prio-* در CSS */
const PRIO_COLOR: Record<Priority, string> = {
  0: 'var(--text-3)',
  1: '#4772e3',
  2: '#f76b15',
  3: '#e5484d',
}

interface Props {
  /** لیست ثابت ( صفحه‌ی لیست‌ها )؛ بدون آن، لیست در فرم انتخاب می‌شود */
  listId?: string
  defaultDue?: ISODate
}

/**
 * افزودن سریع تسک: عنوان + لیست + موعد ( امروز/فردا/انتخاب از تقویم ) + اولویت.
 * وقتی listId داده شده ( صفحه‌ی لیست‌ها ) انتخاب لیست نشان داده نمی‌شود.
 */
export function QuickAdd({ listId: fixedListId, defaultDue }: Props) {
  const { lists: allLists } = useAppState()
  const lists = useMemo(() => allLists.filter((l) => !l.deleted), [allLists])
  const [title, setTitle] = useState('')
  // لیست انتخابی؛ اگر کاربر لیست‌ش را حذف کند به « پیش‌فرض » برمی‌گردد
  const [pickedList, setPickedList] = useState<string | null>(null)
  const listId = fixedListId ?? pickedList ?? lists[0]?.id ?? 'inbox'
  const [due, setDue] = useState<ISODate | undefined>(defaultDue)
  const [priority, setPriority] = useState<Priority>(0)
  const [picking, setPicking] = useState(false)
  const today = todayISO()
  const tomorrow = addDays(today, 1)

  const add = () => {
    if (!title.trim()) return
    dispatch({ type: 'addTask', listId, title, dueDate: due, priority })
    setTitle('')
    setPriority(0)
    setPicking(false)
  }

  const presetChip = (d: ISODate, label: string) => (
    <button type="button" className={`chip${due === d ? ' on' : ''}`} onClick={() => { setDue(due === d ? undefined : d); setPicking(false) }}>
      {label}
    </button>
  )

  return (
    <div className="card quick quick-task">
      <input
        className="field"
        placeholder="افزودن تسک…"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') add() }}
      />
      <div className="quick-row">
        {/* بدون لیست ثابت، انتخاب‌گر لیست */}
        {fixedListId ? undefined : (
          <select className="field quick-list" aria-label="لیست" value={listId} onChange={(e) => setPickedList(e.target.value)}>
            {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        )}
        {presetChip(today, 'امروز')}
        {presetChip(tomorrow, 'فردا')}
        <button
          type="button"
          className={`chip${picking ? ' on' : ''}`}
          aria-label="انتخاب روز از تقویم"
          onClick={() => { setPicking(!picking); if (!picking) setDue(undefined) }}
        >
          <CalendarDays size={13} />
        </button>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          className="chip"
          title={`اولویت: ${PRIORITY_LABEL[priority]}`}
          aria-label={`اولویت ${PRIORITY_LABEL[priority]}؛ برای تغییر بزن`}
          style={{ color: priority > 0 ? PRIO_COLOR[priority] : undefined, borderColor: priority > 0 ? PRIO_COLOR[priority] : undefined }}
          onClick={() => setPriority(PRIORITIES[(PRIORITIES.indexOf(priority) + 1) % 4])}
        >
          <Flag size={13} fill="currentColor" strokeWidth={0} />
          {priority > 0 ? PRIORITY_LABEL[priority] : 'اولویت'}
        </button>
        <button type="button" className="btn primary" onClick={add} disabled={!title.trim()}><Plus size={16} /> افزودن</button>
      </div>
      {picking && (
        <div className="quick-pick">
          <DatePick
            value={due ?? today}
            onChange={(d) => { setDue(d); setPicking(false) }}
          />
        </div>
      )}
    </div>
  )
}
 