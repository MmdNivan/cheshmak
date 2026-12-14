import { Check } from 'lucide-react'

interface Props {
  checked: boolean
  onChange: () => void
  label: string
  /** روز غیربرنامه یا عادت تمام‌شده: تیک خوردنی نیست */
  disabled?: boolean
}

/** دکمه‌ی تیک دایره‌ای؛ برای تسک، زیرتسک و عادت */
export function Checkbox({ checked, onChange, label, disabled }: Props) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className={`check${checked ? ' done' : ''}`}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        onChange()
      }}
    >
      <Check size={14} strokeWidth={3} />
    </button>
  )
}
