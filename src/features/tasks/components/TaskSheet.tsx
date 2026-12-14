import { Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { appRuntime } from '../../../app/bootstrap'
import { useAppState } from '../../../app/state/hooks'
import { todayISO } from '../../../core/jalali'
import { Checkbox } from '../../../shared/ui/Checkbox'
import { DatePick } from '../../../shared/ui/DatePick'
import { Sheet } from '../../../shared/ui/Sheet'
import type { List, Priority, Recurrence, RepeatUnit, Task } from '../domain/types'

const PRIORITIES: { v: Priority; label: string }[] = [
  { v: 0, label: 'بدون' },
  { v: 1, label: 'کم' },
  { v: 2, label: 'متوسط' },
  { v: 3, label: 'فوری' },
]

const UNITS: { v: RepeatUnit; label: string }[] = [
  { v: 'day', label: 'روز' },
  { v: 'week', label: 'هفته' },
  { v: 'month', label: 'ماه' },
  { v: 'year', label: 'سال' },
]

const WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']

interface Props {
  task: Task
  onClose: () => void
}

export function TaskSheet({ task, onClose }: Props) {
  const { lists: allLists } = useAppState()
  const lists = useMemo(() => allLists.filter((l) => !l.deleted), [allLists])
  const [subTitle, setSubTitle] = useState('')
  const patch = (p: Partial<Task>) => appRuntime.dispatch({ type: 'updateTask', id: task.id, patch: p })
  const today = todayISO()

  const setRepeat = (on: boolean) =>
    patch(on ? { recurrence: { unit: 'day', interval: 1 }, recBase: task.dueDate ?? today } : { recurrence: undefined, recBase: undefined })

  const setRecurrence = (r: Partial<Recurrence>) =>
    patch({ recurrence: { unit: 'day', interval: 1, ...task.recurrence, ...r } })

  return (
    <Sheet title="ویرایش تسک" onClose={onClose}>
      <input className="field" value={task.title} placeholder="عنوان" onChange={(e) => patch({ title: e.target.value })} />
      <label>یادداشت</label>
      <textarea className="field" aria-label="یادداشت" rows={2} value={task.note ?? ''} onChange={(e) => patch({ note: e.target.value })} />
      <label>موعد</label>
      <div className="seg">
        <button type="button" className={!task.dueDate ? 'on' : ''} onClick={() => patch({ dueDate: undefined, dueTime: undefined })}>بدون موعد</button>
        {task.dueDate && <button type="button" className="on" onClick={() => patch({ dueDate: today })}>امروز</button>}
      </div>
      {task.dueDate && (
        <>
          <div style={{ marginTop: 8 }}>
            <DatePick value={task.dueDate} onChange={(d) => patch({ dueDate: d })} />
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <input className="field" aria-label="ساعت موعد" type="time" value={task.dueTime ?? ''} onChange={(e) => patch({ dueTime: e.target.value || undefined })} />
          </div>
        </>
      )}

      <label>لیست</label>
      <select className="field" aria-label="لیست" value={task.listId} onChange={(e) => patch({ listId: e.target.value })}>
        {lists.map((l: List) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>

      <label>اولویت</label>
      <div className="seg">
        {PRIORITIES.map((p) => (
          <button key={p.v} type="button" className={task.priority === p.v ? 'on' : ''} onClick={() => patch({ priority: p.v })}>{p.label}</button>
        ))}
      </div>

      <label>تکرار</label>
      <div className="seg">
        <button type="button" className={!task.recurrence ? 'on' : ''} onClick={() => setRepeat(false)}>بدون تکرار</button>
        <button type="button" className={task.recurrence ? 'on' : ''} onClick={() => setRepeat(true)}>تکرارشونده</button>
      </div>
      {task.recurrence && (
        <>
          <div className="row" style={{ marginTop: 8 }}>
            <input className="field" aria-label="فاصله‌ی تکرار" type="number" min={1} value={task.recurrence.interval} onChange={(e) => setRecurrence({ interval: Math.max(1, Number(e.target.value) || 1) })} />
            <select className="field" aria-label="واحد تکرار" value={task.recurrence.unit} onChange={(e) => setRecurrence({ unit: e.target.value as RepeatUnit })}>
              {UNITS.map((u) => <option key={u.v} value={u.v}>{u.label}</option>)}
            </select>
          </div>
          {task.recurrence.unit === 'week' && (
            <div className="seg" style={{ marginTop: 8 }}>
              {WEEKDAYS.map((w, i) => {
                const days = task.recurrence!.weekdays ?? []
                const on = days.includes(i)
                return (
                  <button key={w} type="button" className={on ? 'on' : ''} onClick={() => setRecurrence({ weekdays: on ? days.filter((d) => d !== i) : [...days, i] })}>{w}</button>
                )
              })}
            </div>
          )}
        </>
      )}

      <label>زیرتسک‌ها</label>
      {task.subtasks.map((s) => (
        <div key={s.id} className={`subtask-row${s.done ? ' done' : ''}`}>
          <Checkbox checked={s.done} label="زیرتسک" onChange={() => appRuntime.dispatch({ type: 'toggleSubtask', id: task.id, subId: s.id })} />
          <span style={{ flex: 1 }}>{s.title}</span>
          <button type="button" className="btn icon" aria-label="حذف زیرتسک" onClick={() => appRuntime.dispatch({ type: 'deleteSubtask', id: task.id, subId: s.id })}><Trash2 size={16} /></button>
        </div>
      ))}
      <div className="row" style={{ marginTop: 6 }}>
        <input className="field" value={subTitle} placeholder="زیرتسک جدید" onChange={(e) => setSubTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && subTitle.trim()) { appRuntime.dispatch({ type: 'addSubtask', id: task.id, title: subTitle }); setSubTitle('') } }} />
        <button type="button" className="btn" aria-label="افزودن زیرتسک" onClick={() => { if (subTitle.trim()) { appRuntime.dispatch({ type: 'addSubtask', id: task.id, title: subTitle }); setSubTitle('') } }}><Plus size={16} /></button>
      </div>

      <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn danger" onClick={() => { appRuntime.dispatch({ type: 'deleteTask', id: task.id }); onClose() }}><Trash2 size={16} /> حذف تسک</button>
      </div>
    </Sheet>
  )
}
