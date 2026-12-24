import { useEffect, useRef } from 'react'

export type TextEdit = {
  id: string | null
  x: number
  y: number
  value: string
  color: string
  size: number
}

type Props = {
  edit: TextEdit
  onChange: (e: TextEdit) => void
  onCommit: (e: TextEdit | null) => void
}

export function TextEditor({ edit, onChange, onCommit }: Props) {
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    ref.current?.focus()
  }, [])

  return (
    <input
      ref={ref}
      value={edit.value}
      aria-label="Nội dung chữ ghi chú"
      onChange={(e) => onChange({ ...edit, value: e.target.value })}
      onBlur={() => onCommit(edit)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onCommit(edit)
        } else if (e.key === 'Escape') {
          e.stopPropagation()
          onCommit(null)
        }
      }}
      className="pointer-events-auto absolute bg-transparent font-semibold outline-1 outline-dashed outline-offset-2"
      style={{
        left: edit.x,
        top: edit.y,
        color: edit.color,
        outlineColor: edit.color,
        fontSize: edit.size,
        lineHeight: 1.3,
        width: `${Math.max(4, edit.value.length + 2)}ch`,
        minWidth: edit.size * 3,
        padding: 0,
      }}
    />
  )
}
