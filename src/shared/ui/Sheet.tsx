import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useBackHandler } from '../hooks/useBackHandler'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

/** برگه‌ی ویرایش که از پایین باز می‌شود؛ با Esc و دکمه‌ی Back اندروید بسته می‌شود */
export function Sheet({ title, onClose, children }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useBackHandler(true, onClose)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    // اسکرول صفحه‌ی پشت قفل می‌شود
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    closeRef.current?.focus()
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h3>{title}</h3>
          <button ref={closeRef} type="button" className="btn icon" onClick={onClose} aria-label="بستن">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </>
  )
}
