import { STAGES, type StageKey } from '../stages'
import { CropIcon } from './CropIcon'

interface Props {
  value: StageKey
  onChange: (stage: StageKey) => void
  disabled?: boolean
}

// A status chip that is also a native <select>, so it works with keyboard and phone pickers.
export function StatusSelect({ value, onChange, disabled }: Props) {
  return (
    <label className={`chip chip--${value} status-select`} onClick={(e) => e.stopPropagation()}>
      <CropIcon stage={value} size={18} />
      <select
        value={value}
        disabled={disabled}
        aria-label="Status"
        onChange={(e) => onChange(e.target.value as StageKey)}
      >
        {STAGES.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  )
}
