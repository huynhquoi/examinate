import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { normRect, toContentPoint, topShapeAt } from './annotation-geometry'
import { ShapeSvg } from './annotation-shapes-svg'
import { widthFor, type Shape, type ToolId } from './annotation-types'
import { TextEditor, type TextEdit } from './annotation-text-editor'

type Props = {
  shapes: Shape[]
  tool: ToolId
  color: string
  sizeIdx: number
  hidden: boolean
  onAdd: (s: Shape) => void
  onReplace: (s: Shape) => void
  onErase: (ids: ReadonlySet<string>) => void
}

const ERASE_TOLERANCE = 6
const newId = () => crypto.randomUUID()

export function AnnotationOverlay(p: Props) {
  const { tool, color, sizeIdx } = p
  const svgRef = useRef<SVGSVGElement>(null)
  const [draft, setDraft] = useState<Shape | null>(null)
  const [erased, setErased] = useState<ReadonlySet<string>>(new Set())
  const [edit, setEdit] = useState<TextEdit | null>(null)
  const editRef = useRef<TextEdit | null>(null)
  const drawing = useRef(false)
  const start = useRef({ x: 0, y: 0 })
  const erasedRef = useRef<Set<string>>(new Set())
  const [size, setSize] = useState({ w: 0, h: 0 })

  // Keep the SVG box in step with the content height (explanation expands after Kiểm tra).
  useEffect(() => {
    const el = svgRef.current?.parentElement
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const point = (e: RPointerEvent) => toContentPoint(e.clientX, e.clientY, svgRef.current!.getBoundingClientRect())
  const width = widthFor(tool, sizeIdx)

  function openEdit(e: TextEdit) {
    editRef.current = e
    setEdit(e)
  }

  // Enter and the blur caused by unmounting both land here; only the first one may commit.
  function commitEdit(next: TextEdit | null) {
    if (editRef.current === null) return
    editRef.current = null
    setEdit(null)
    if (next === null) return
    const text = next.value.trim()
    if (next.id !== null) {
      const old = p.shapes.find((s) => s.id === next.id)
      if (!old || old.kind !== 'text') return
      if (text === '') p.onErase(new Set([next.id]))
      else if (text !== old.text) p.onReplace({ ...old, text })
    } else if (text !== '') {
      p.onAdd({
        id: newId(),
        kind: 'text',
        color: next.color,
        size: next.size,
        x: next.x,
        y: next.y,
        text,
      })
    }
  }

  function eraseAt(x: number, y: number) {
    const live = p.shapes.filter((s) => !erasedRef.current.has(s.id))
    const hit = topShapeAt(live, x, y, ERASE_TOLERANCE)
    if (hit) {
      erasedRef.current.add(hit.id)
      setErased(new Set(erasedRef.current))
    }
  }

  function onDown(e: RPointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const { x, y } = point(e)
    if (tool === 'text') {
      commitEdit(edit)
      const hit = topShapeAt(
        p.shapes.filter((s) => s.kind === 'text'),
        x,
        y,
        2,
      )
      if (hit && hit.kind === 'text')
        openEdit({
          id: hit.id,
          x: hit.x,
          y: hit.y,
          value: hit.text,
          color: hit.color,
          size: hit.size,
        })
      else openEdit({ id: null, x, y, value: '', color, size: width })
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    start.current = { x, y }
    if (tool === 'eraser') {
      erasedRef.current = new Set()
      return eraseAt(x, y)
    }
    const base = { id: newId(), color, size: width }
    const pr = e.pointerType === 'pen' ? e.pressure : 0.5
    if (tool === 'pen' || tool === 'highlighter') setDraft({ ...base, kind: tool, points: [{ x, y, p: pr }] })
    else if (tool === 'rect') setDraft({ ...base, kind: 'rect', x, y, w: 0, h: 0 })
    else if (tool === 'arrow') setDraft({ ...base, kind: 'arrow', x1: x, y1: y, x2: x, y2: y })
  }

  function onMove(e: RPointerEvent<SVGSVGElement>) {
    if (!drawing.current) return
    const { x, y } = point(e)
    if (tool === 'eraser') return eraseAt(x, y)
    setDraft((d) => {
      if (!d) return d
      if (d.kind === 'pen' || d.kind === 'highlighter') {
        return {
          ...d,
          points: [...d.points, { x, y, p: e.pointerType === 'pen' ? e.pressure : 0.5 }],
        }
      }
      if (d.kind === 'rect') return { ...d, ...normRect(start.current.x, start.current.y, x, y) }
      if (d.kind === 'arrow') return { ...d, x2: x, y2: y }
      return d
    })
  }

  function onUp() {
    if (!drawing.current) return
    drawing.current = false
    if (tool === 'eraser') {
      p.onErase(erasedRef.current)
      erasedRef.current = new Set()
      return setErased(new Set())
    }
    const d = draft
    setDraft(null)
    if (!d) return
    if (d.kind === 'rect' && (d.w < 3 || d.h < 3)) return
    if (d.kind === 'arrow' && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < 6) return
    p.onAdd(d)
  }

  const passThrough = tool === 'pointer' || p.hidden
  const cursor = tool === 'text' ? 'text' : tool === 'eraser' ? 'cell' : 'crosshair'

  return (
    <>
      <svg
        ref={svgRef}
        width={size.w}
        height={size.h}
        className="absolute inset-0 overflow-visible"
        style={{
          pointerEvents: passThrough ? 'none' : 'auto',
          touchAction: 'none',
          cursor,
          visibility: p.hidden ? 'hidden' : 'visible',
        }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onMouseDown={(e) => tool === 'text' && e.preventDefault()}
        data-testid="annotation-svg"
      >
        {p.shapes.map((s) => (erased.has(s.id) || s.id === edit?.id ? null : <ShapeSvg key={s.id} shape={s} />))}
        {draft && <ShapeSvg shape={draft} />}
      </svg>
      {edit && !p.hidden && <TextEditor edit={edit} onChange={openEdit} onCommit={commitEdit} />}
    </>
  )
}
