import { arrowHead } from './annotation-geometry'
import { strokePath } from './annotation-render-path'
import type { Shape } from './annotation-types'

export function ShapeSvg({ shape: s }: { shape: Shape }) {
  switch (s.kind) {
    case 'pen':
    case 'highlighter':
      return (
        <path
          d={strokePath(
            s.points,
            s.size,
            s.kind,
            s.points.some((p) => p.p !== 0.5),
          )}
          fill={s.color}
          fillOpacity={s.kind === 'highlighter' ? 0.35 : 1}
        />
      )
    case 'rect':
      return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={2} fill="none" stroke={s.color} strokeWidth={s.size} />
    case 'arrow': {
      const [a, b] = arrowHead(s.x1, s.y1, s.x2, s.y2, s.size)
      return (
        <path
          d={`M ${s.x1} ${s.y1} L ${s.x2} ${s.y2} M ${a.x} ${a.y} L ${s.x2} ${s.y2} L ${b.x} ${b.y}`}
          fill="none"
          stroke={s.color}
          strokeWidth={s.size}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )
    }
    case 'text':
      return (
        <text
          x={s.x}
          y={s.y}
          dominantBaseline="hanging"
          fill={s.color}
          fontSize={s.size}
          fontWeight={600}
          style={{ whiteSpace: 'pre' }}
        >
          {s.text}
        </text>
      )
  }
}
