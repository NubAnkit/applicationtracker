// Small one-color pixel icons that follow the text color. '#' is a filled pixel.

const GLYPHS = {
  funnel: ['#######', '.#####.', '..###..', '..###..', '..###..'],
  arrowUp: ['..#..', '.###.', '#####'],
  arrowDown: ['#####', '.###.', '..#..'],
  arrowRight: ['#..', '##.', '###', '##.', '#..'],
}

interface Props {
  glyph: keyof typeof GLYPHS
  scale?: number // screen pixels per glyph pixel
}

export function PixelGlyph({ glyph, scale = 2 }: Props) {
  const rows = GLYPHS[glyph]
  const w = rows[0].length
  const h = rows.length
  return (
    <svg className="glyph" width={w * scale} height={h * scale} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) =>
        [...row].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" /> : null)),
      )}
    </svg>
  )
}
