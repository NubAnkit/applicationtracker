import { STAGE_BY_KEY, type StageKey } from '../stages'
import { CropIcon } from './CropIcon'

export function StatusChip({ stage }: { stage: StageKey }) {
  const s = STAGE_BY_KEY[stage]
  return (
    <span className={`chip chip--${stage}`} title={s.crop}>
      <CropIcon stage={stage} size={18} />
      {s.label}
    </span>
  )
}
