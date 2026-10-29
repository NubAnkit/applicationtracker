import type { StageKey } from '../stages'
import { SPRITES, SPRITE_COLORS } from './sprites'

interface Props {
  stage: StageKey
  size?: number
  title?: string
}

export function CropIcon({ stage, size = 24, title }: Props) {
  const rows = SPRITES[stage]
  return (
    <svg
      className="crop-icon"
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) =>
          ch === '.' ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={SPRITE_COLORS[ch]} />,
        ),
      )}
    </svg>
  )
}
