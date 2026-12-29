import { useEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnnotationOverlay } from './annotation-overlay'
import { AnnotationToolbar } from './annotation-toolbar'
import {
  addShape,
  canRedo,
  canUndo,
  clearAll,
  emptyHistory,
  redo,
  removeShapes,
  replaceShape,
  undo,
  type History,
} from './annotation-history'
import { isNotebookBeside } from './notebook/notebook-layout'
import { PALETTE, type Shape, type ToolId } from './annotation-types'

type Action =
  | { t: 'add'; s: Shape }
  | { t: 'replace'; s: Shape }
  | { t: 'erase'; ids: ReadonlySet<string> }
  | { t: 'undo' | 'redo' | 'clear' | 'reset' }

function reduce(h: History, a: Action): History {
  switch (a.t) {
    case 'add':
      return addShape(h, a.s)
    case 'replace':
      return replaceShape(h, a.s)
    case 'erase':
      return removeShapes(h, a.ids)
    case 'undo':
      return undo(h)
    case 'redo':
      return redo(h)
    case 'clear':
      return clearAll(h)
    case 'reset':
      return emptyHistory
  }
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)

type Props = {
  groupId: string
  toolbarSlot: HTMLElement | null
  open: boolean
  onClose: () => void
  notebookOpen: boolean
  onToggleNotebook: () => void
}

const NOTICE_MS = 4000

// Mounted inside a `relative` wrapper that holds the group content; shapes use that wrapper's coordinates.
export default function AnnotationToolkit({ groupId, toolbarSlot, open, onClose, notebookOpen, onToggleNotebook }: Props) {
  const [history, dispatch] = useReducer(reduce, emptyHistory)
  const [tool, setTool] = useState<ToolId>('pointer')
  const [color, setColor] = useState<string>(PALETTE[0].value)
  const [sizeIdx, setSizeIdx] = useState(1)
  const [hidden, setHidden] = useState(false)
  const [notice, setNotice] = useState(false)

  useEffect(() => {
    dispatch({ t: 'reset' })
  }, [groupId])

  // Beside the exam the notebook reflows the content, so existing strokes would land on the wrong words.
  const hasShapes = history.present.length > 0
  const lastNotebookOpen = useRef(notebookOpen)
  useEffect(() => {
    if (lastNotebookOpen.current === notebookOpen) return
    lastNotebookOpen.current = notebookOpen
    if (!isNotebookBeside()) return
    dispatch({ t: 'reset' })
    if (hasShapes) setNotice(true)
  }, [notebookOpen, hasShapes])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(false), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') return setTool('pointer')
      if (isTyping(e.target) || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return
      e.preventDefault()
      dispatch({ t: e.shiftKey ? 'redo' : 'undo' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  function pick(t: ToolId) {
    setTool(t)
    if (t !== 'pointer') setHidden(false)
  }

  const activeTool: ToolId = open ? tool : 'pointer'

  return (
    <div className="pointer-events-none absolute inset-0 z-30" data-annotation-root>
      <AnnotationOverlay
        shapes={history.present}
        tool={activeTool}
        color={color}
        sizeIdx={sizeIdx}
        hidden={hidden}
        onAdd={(s) => dispatch({ t: 'add', s })}
        onReplace={(s) => dispatch({ t: 'replace', s })}
        onErase={(ids) => dispatch({ t: 'erase', ids })}
      />
      {open &&
        toolbarSlot &&
        createPortal(
          <AnnotationToolbar
            tool={tool}
            color={color}
            sizeIdx={sizeIdx}
            hidden={hidden}
            canUndo={canUndo(history)}
            canRedo={canRedo(history)}
            hasShapes={hasShapes}
            notebookOpen={notebookOpen}
            onTool={pick}
            onColor={setColor}
            onSize={setSizeIdx}
            onUndo={() => dispatch({ t: 'undo' })}
            onRedo={() => dispatch({ t: 'redo' })}
            onToggleHidden={() => {
              setHidden((v) => !v)
              setTool('pointer')
            }}
            onClear={() => dispatch({ t: 'clear' })}
            onToggleNotebook={onToggleNotebook}
            onClose={onClose}
          />,
          toolbarSlot,
        )}
      {notice &&
        toolbarSlot &&
        createPortal(
          <p role="status" className="text-muted-foreground bg-card mt-1 rounded-md px-2 py-1 text-xs">
            Đã xoá nét vẽ vì bố cục đề thay đổi.
          </p>,
          toolbarSlot,
        )}
    </div>
  )
}
