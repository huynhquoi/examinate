import { getStroke } from 'perfect-freehand'
import type { Pt, ToolId } from './annotation-types'

export function strokePath(points: readonly Pt[], size: number, tool: ToolId, pen: boolean): string {
  const outline = getStroke(
    points.map((p) => [p.x, p.y, p.p]),
    {
      size,
      thinning: tool === 'highlighter' ? 0 : 0.55,
      smoothing: 0.6,
      streamline: 0.5,
      simulatePressure: !pen,
    },
  )
  if (outline.length === 0) return ''
  const d = outline.reduce<string[]>((acc, [x0, y0], i, arr) => {
    const [x1, y1] = arr[(i + 1) % arr.length]
    acc.push(`${x0.toFixed(2)},${y0.toFixed(2)} ${((x0 + x1) / 2).toFixed(2)},${((y0 + y1) / 2).toFixed(2)}`)
    return acc
  }, [])
  return `M ${d[0]} Q ${d.join(' ')} Z`
}
