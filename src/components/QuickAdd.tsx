import { Plus } from 'lucide-react'
import { useState } from 'react'
import { dispatch } from '../lib/appStore'
import { addDays, todayISO, type ISODate } from '../lib/jalali'

/** افزودن سریع تسک: عنوان + موعد ( امروز، فردا یا بدون موعد ) */
export function QuickAdd({ listId, defaultDue }: { listId: string; defaultDue?: ISODate }) {
  const [title, setTitle] = useState('')
  const [due, setDue] = useState<ISODate | undefined>(defaultDue)
  const today = todayISO()
  const tomorrow = addDays(today, 1)

  const add = () => {
    if (!title.trim()) return
    dispatch({ type: 'addTask', listId, title, dueDate: due })
    setTitle('')
  }

  return (
    <div className="card quick">
      <input
        className="field"
        placeholder="افزودن تسک…"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') add() }}
      />
      <div className="quick-row">
        <button type="button" className={`chip${due === today ? ' on' : ''}`} onClick={() => setDue(due === today ? undefined : today)}>امروز</button>
        <button type="button" className={`chip${due === tomorrow ? ' on' : ''}`} onClick={() => setDue(due === tomorrow ? undefined : tomorrow)}>فردا</button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn primary" onClick={add} disabled={!title.trim()}><Plus size={16} /> افزودن</button>
      </div>
    </div>
  )
}
