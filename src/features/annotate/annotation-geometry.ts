import type { Bounds, Pt, Shape } from './annotation-types'

export function toContentPoint(clientX: number, clientY: number, box: { left: number; top: number }) {
  return { x: clientX - box.left, y: clientY - box.top }
}

export function normRect(x1: number, y1: number, x2: number, y2: number): Bounds {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  }
}

export function distToSegment(
  px: number,
  py: number,
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / len2))
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
}

// Single-line text: width is an estimate, good enough for hit-testing and the editor box.
export function textBounds(s: { x: number; y: number; text: string; size: number }): Bounds {
  return {
    x: s.x,
    y: s.y,
    w: Math.max(1, s.text.length) * s.size * 0.6,
    h: s.size * 1.3,
  }
}

export function shapeBounds(s: Shape): Bounds {
  switch (s.kind) {
    case 'rect':
      return { x: s.x, y: s.y, w: s.w, h: s.h }
    case 'arrow':
      return normRect(s.x1, s.y1, s.x2, s.y2)
    case 'text':
      return textBounds(s)
    default: {
      const xs = s.points.map((p) => p.x)
      const ys = s.points.map((p) => p.y)
      const x = Math.min(...xs)
      const y = Math.min(...ys)
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
    }
  }
}

const inBounds = (b: Bounds, x: number, y: number, tol: number) =>
  x >= b.x - tol && x <= b.x + b.w + tol && y >= b.y - tol && y <= b.y + b.h + tol

function hitPolyline(points: readonly Pt[], x: number, y: number, reach: number): boolean {
  if (points.length === 1) return Math.hypot(x - points[0].x, y - points[0].y) <= reach
  for (let i = 1; i < points.length; i++) {
    if (distToSegment(x, y, points[i - 1], points[i]) <= reach) return true
  }
  return false
}

export function hitShape(s: Shape, x: number, y: number, tol: number): boolean {
  switch (s.kind) {
    case 'pen':
    case 'highlighter':
      return hitPolyline(s.points, x, y, tol + s.size / 2)
    // Arrow uses its segment, not its bounds: a diagonal arrow's box would swallow the neighbouring text.
    case 'arrow':
      return distToSegment(x, y, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }) <= tol + s.size / 2
    default:
      return inBounds(shapeBounds(s), x, y, tol)
  }
}

export function topShapeAt(shapes: readonly Shape[], x: number, y: number, tol: number): Shape | null {
  for (let i = shapes.length - 1; i >= 0; i--) if (hitShape(shapes[i], x, y, tol)) return shapes[i]
  return null
}

export function arrowHead(x1: number, y1: number, x2: number, y2: number, width: number): [Pt, Pt] {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const len = 10 + width * 2
  const spread = Math.PI / 7
  const at = (a: number): Pt => ({
    x: x2 - len * Math.cos(a),
    y: y2 - len * Math.sin(a),
    p: 0.5,
  })
  return [at(angle - spread), at(angle + spread)]
}
