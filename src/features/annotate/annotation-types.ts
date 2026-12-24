export type ToolId = 'pointer' | 'pen' | 'highlighter' | 'text' | 'rect' | 'arrow' | 'eraser'

export type Pt = { x: number; y: number; p: number }

type Base = { id: string; color: string; size: number }

export type Shape = Base &
  (
    | { kind: 'pen' | 'highlighter'; points: Pt[] }
    | { kind: 'rect'; x: number; y: number; w: number; h: number }
    | { kind: 'arrow'; x1: number; y1: number; x2: number; y2: number }
    | { kind: 'text'; x: number; y: number; text: string }
  )

export type Bounds = { x: number; y: number; w: number; h: number }

// Readable on both the light card and the dark card surface.
export const PALETTE = [
  { name: 'Đỏ', value: '#ef4444' },
  { name: 'Cam', value: '#f97316' },
  { name: 'Vàng', value: '#eab308' },
  { name: 'Xanh lá', value: '#22c55e' },
  { name: 'Xanh dương', value: '#3b82f6' },
  { name: 'Tím', value: '#a855f7' },
] as const

export const SIZE_LABELS = ['Nhỏ', 'Vừa', 'Lớn'] as const

const STROKE_WIDTHS = [2, 4, 8]
const HIGHLIGHTER_WIDTHS = [12, 20, 30]
const FONT_SIZES = [16, 20, 28]

export function widthFor(tool: ToolId, sizeIdx: number): number {
  const i = Math.min(Math.max(sizeIdx, 0), 2)
  if (tool === 'highlighter') return HIGHLIGHTER_WIDTHS[i]
  if (tool === 'text') return FONT_SIZES[i]
  return STROKE_WIDTHS[i]
}
