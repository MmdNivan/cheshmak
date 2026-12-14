import { Sheet } from './Sheet'

interface Props {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** دیالوگ تأیید داخلی هماهنگ با ظاهر برنامه ( جایگزین confirm مرورگر ) */
export function ConfirmDialog({ open, title, message, confirmLabel, danger, onConfirm, onCancel }: Props) {
  if (!open) return null
  return (
    <Sheet title={title} onClose={onCancel}>
      <p style={{ margin: '4px 0 18px', color: 'var(--text-2)', fontSize: 14 }}>{message}</p>
      <div className="row">
        <button type="button" className="btn" onClick={onCancel}>انصراف</button>
        <button type="button" className={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}
