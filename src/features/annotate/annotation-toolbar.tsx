import {
  Eraser,
  Eye,
  EyeOff,
  Highlighter,
  MousePointer2,
  MoveUpRight,
  NotebookPen,
  Pen,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { PALETTE, SIZE_LABELS, type ToolId } from './annotation-types'
import { toolbarButton as btn, toolbarButtonActive as active } from './toolbar-styles'

type Props = {
  tool: ToolId
  color: string
  sizeIdx: number
  hidden: boolean
  canUndo: boolean
  canRedo: boolean
  hasShapes: boolean
  notebookOpen: boolean
  onTool: (t: ToolId) => void
  onColor: (c: string) => void
  onSize: (i: number) => void
  onUndo: () => void
  onRedo: () => void
  onToggleHidden: () => void
  onClear: () => void
  onToggleNotebook: () => void
  onClose: () => void
}

const TOOLS: Array<{ id: ToolId; label: string; Icon: LucideIcon }> = [
  { id: 'pointer', label: 'Con trỏ (chọn đáp án)', Icon: MousePointer2 },
  { id: 'pen', label: 'Bút vẽ', Icon: Pen },
  { id: 'highlighter', label: 'Bút dạ quang', Icon: Highlighter },
  { id: 'text', label: 'Chữ', Icon: Type },
  { id: 'rect', label: 'Hình chữ nhật', Icon: Square },
  { id: 'arrow', label: 'Mũi tên', Icon: MoveUpRight },
  { id: 'eraser', label: 'Tẩy (xoá cả nét)', Icon: Eraser },
]

const group = 'flex shrink-0 items-center gap-1'
const divider = 'bg-border h-6 w-px shrink-0'

export function AnnotationToolbar(p: Props) {
  return (
    <div
      role="toolbar"
      aria-label="Công cụ giáo viên"
      className="border-border bg-card flex items-center gap-2 overflow-x-auto rounded-xl border p-1.5 shadow-sm"
    >
      <div className={group}>
        <button
          type="button"
          title="Sổ ghi chú"
          aria-label="Sổ ghi chú"
          aria-pressed={p.notebookOpen}
          onClick={p.onToggleNotebook}
          className={cn(btn, p.notebookOpen && active)}
        >
          <NotebookPen className="size-4" />
        </button>
      </div>
      <div className={divider} />
      <div className={group}>
        {TOOLS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={p.tool === id}
            onClick={() => p.onTool(id)}
            className={cn(btn, p.tool === id && active)}
          >
            <Icon className="size-4" />
          </button>
        ))}
      </div>
      <div className={divider} />
      <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Màu">
        {PALETTE.map((c) => (
          <button
            key={c.value}
            type="button"
            title={c.name}
            aria-label={`Màu ${c.name}`}
            aria-pressed={p.color === c.value}
            onClick={() => p.onColor(c.value)}
            className={cn(
              'flex size-7 items-center justify-center rounded-full pointer-coarse:size-9',
              p.color === c.value && 'ring-foreground ring-2 ring-offset-1 ring-offset-card',
            )}
          >
            <span className="size-5 rounded-full" style={{ background: c.value }} />
          </button>
        ))}
      </div>
      <div className={divider} />
      <div className={group} role="group" aria-label="Cỡ nét">
        {SIZE_LABELS.map((label, i) => (
          <button
            key={label}
            type="button"
            title={`Cỡ ${label.toLowerCase()}`}
            aria-label={`Cỡ ${label.toLowerCase()}`}
            aria-pressed={p.sizeIdx === i}
            onClick={() => p.onSize(i)}
            className={cn(btn, p.sizeIdx === i && active)}
          >
            <span className="bg-current rounded-full" style={{ width: 4 + i * 4, height: 4 + i * 4 }} />
          </button>
        ))}
      </div>
      <div className={divider} />
      <div className={group}>
        <button
          type="button"
          title="Hoàn tác (Ctrl/Cmd+Z)"
          aria-label="Hoàn tác"
          disabled={!p.canUndo}
          onClick={p.onUndo}
          className={btn}
        >
          <Undo2 className="size-4" />
        </button>
        <button
          type="button"
          title="Làm lại (Shift+Ctrl/Cmd+Z)"
          aria-label="Làm lại"
          disabled={!p.canRedo}
          onClick={p.onRedo}
          className={btn}
        >
          <Redo2 className="size-4" />
        </button>
        <button
          type="button"
          title={p.hidden ? 'Hiện nét vẽ' : 'Ẩn nét vẽ'}
          aria-label={p.hidden ? 'Hiện nét vẽ' : 'Ẩn nét vẽ'}
          aria-pressed={p.hidden}
          onClick={p.onToggleHidden}
          className={cn(btn, p.hidden && active)}
        >
          {p.hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
        <button
          type="button"
          title="Xoá hết"
          aria-label="Xoá hết"
          disabled={!p.hasShapes}
          onClick={p.onClear}
          className={btn}
        >
          <Trash2 className="size-4" />
        </button>
        <button type="button" title="Đóng công cụ" aria-label="Đóng công cụ" onClick={p.onClose} className={btn}>
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
