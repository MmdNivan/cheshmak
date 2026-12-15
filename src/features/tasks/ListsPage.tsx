import { Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { appRuntime } from '../../app/bootstrap'
import { useAppState, useToday } from '../../app/state/hooks'
import { PALETTE } from '../../core/sync'
import { QuickAdd } from './components/QuickAdd'
import { TaskRow } from './components/TaskRow'
import { TaskSheet } from './components/TaskSheet'

export function ListsPage() {
  const { lists: allLists, tasks } = useAppState()
  const lists = useMemo(() => allLists.filter((l) => !l.deleted), [allLists])
  const [selected, setSelected] = useState<string>(lists[0]?.id ?? 'inbox')
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState<string>(PALETTE[0])
  const today = useToday()
  const list = lists.find((l) => l.id === selected) ?? lists[0]
  const activeListId = list?.id ?? 'inbox'
  const items = useMemo(
    () => tasks
      .filter((t) => !t.deleted && t.listId === activeListId)
      .sort((a, b) => Number(a.done) - Number(b.done) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')),
    [tasks, activeListId],
  )
  const open = tasks.find((t) => t.id === openId)

  const addList = () => {
    if (!newName.trim()) return
    appRuntime.dispatch({ type: 'addList', name: newName, color: newColor })
    setNewName('')
    setAdding(false)
  }

  return (
    <>
      <h1 className="page-title">لیست‌ها</h1>
      <div className="card">
        {lists.map((l) => {
          const count = tasks.filter((t) => !t.deleted && !t.done && t.listId === l.id).length
          return (
            <button key={l.id} type="button" className="row-item" style={{ width: '100%', textAlign: 'right', background: l.id === selected ? 'var(--accent-soft)' : undefined }} onClick={() => setSelected(l.id)}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <i className="dot" style={{ background: l.color, marginTop: 0 }} />
                {l.name}
              </span>
              <span style={{ color: 'var(--text-2)' }}>{count}</span>
            </button>
          )
        })}
        {adding ? (
          <div className="quick form">
            <input className="field" placeholder="نام لیست" value={newName} autoFocus onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addList() }} />
            <div className="swatches">
              {PALETTE.map((c) => <button key={c} type="button" className={`swatch${newColor === c ? ' on' : ''}`} style={{ background: c }} onClick={() => setNewColor(c)} aria-label={c} />)}
            </div>
            <div className="row">
              <button type="button" className="btn" onClick={() => setAdding(false)}>انصراف</button>
              <button type="button" className="btn primary" onClick={addList}>ساخت</button>
            </div>
          </div>
        ) : (
          <button type="button" className="row-item" style={{ width: '100%', color: 'var(--accent)' }} onClick={() => setAdding(true)}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Plus size={16} /> لیست جدید</span>
          </button>
        )}
      </div>

      {list && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '18px 0 10px' }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>{list.name}</h2>
            {list.id !== 'inbox' && (
              <button type="button" className="btn icon danger" aria-label="حذف لیست" onClick={() => { appRuntime.dispatch({ type: 'deleteList', id: list.id }); setSelected('inbox') }}>
                <Trash2 size={17} />
              </button>
            )}
          </div>
          <QuickAdd listId={list.id} />
          <div className="card">
            {items.length === 0 && <div className="empty">تسکی در این لیست نیست</div>}
            {items.map((t) => <TaskRow key={t.id} task={t} lists={lists} today={today} onOpen={setOpenId} />)}
          </div>
        </>
      )}
      {open && <TaskSheet task={open} onClose={() => setOpenId(null)} />}
    </>
  )
}
