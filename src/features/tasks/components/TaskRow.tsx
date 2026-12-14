import { ChevronDown, ChevronUp, Flag, Repeat2 } from 'lucide-react'
import { useState } from 'react'
import { appRuntime } from '../../../app/bootstrap'
import { formatRelative } from '../../../core/format'
import type { ISODate } from '../../../core/jalali'
import { Checkbox } from '../../../shared/ui/Checkbox'
import { PRIORITY_LABEL } from '../domain/recurrence'
import type { List, Recurrence, Task } from '../domain/types'

const UNIT_LABEL: Record<Recurrence['unit'], string> = {
  day: 'روزانه',
  week: 'هفتگی',
  month: 'ماهانه',
  year: 'سالانه',
}

export function repeatLabel(r: Recurrence): string {
  return r.interval > 1 ? `هر ${r.interval} ${UNIT_LABEL[r.unit].replace('انه', '')}` : UNIT_LABEL[r.unit]
}

interface Props {
  task: Task
  lists: List[]
  today: ISODate
  onOpen: (id: string) => void
}

/** یک سطر تسک؛ کلیک روی متن برگه‌ی ویرایش را باز می‌کند */
export function TaskRow({ task, lists, today, onOpen }: Props) {
  const [open, setOpen] = useState(false)
  const list = lists.find((l) => l.id === task.listId)
  const doneCount = task.subtasks.filter((s) => s.done).length
  const hasSubs = task.subtasks.length > 0

  return (
    <div className={`task${task.done ? ' done' : ''}`}>
      <Checkbox
        checked={task.done}
        label={task.done ? 'بازگردانی' : 'انجام شد'}
        onChange={() => appRuntime.dispatch({ type: 'toggleTask', id: task.id, today })}
      />
      <div className="task-main">
        <button type="button" className="task-title" onClick={() => onOpen(task.id)}>{task.title}</button>
        <div className="task-meta">
          {task.dueDate && (
            <span className={task.dueDate < today && !task.done ? 'overdue' : ''}>
              {formatRelative(task.dueDate, today)}{task.dueTime ? `، ${task.dueTime}` : ''}
            </span>
          )}
          {list && list.id !== 'inbox' && <span>{list.name}</span>}
          {task.recurrence && <span><Repeat2 size={12} /> {repeatLabel(task.recurrence)}</span>}
          {hasSubs && <span>{doneCount}/{task.subtasks.length}</span>}
        </div>
        {open && task.subtasks.length > 0 && (
          <div className="subtasks">
            {task.subtasks.map((s) => (
              <div key={s.id} className={`subtask-row${s.done ? ' done' : ''}`}>
                <Checkbox checked={s.done} label="زیرتسک" onChange={() => appRuntime.dispatch({ type: 'toggleSubtask', id: task.id, subId: s.id })} />
                <span>{s.title}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <span className={`prio prio-${task.priority}`} title={PRIORITY_LABEL[task.priority]}>
        {task.priority > 0 && <Flag size={15} fill="currentColor" strokeWidth={0} />}
      </span>
      {hasSubs && (
        <button type="button" className="btn icon" aria-label="زیرتسک‌ها" onClick={() => setOpen((v) => !v)}>
          {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>
      )}
    </div>
  )
}
