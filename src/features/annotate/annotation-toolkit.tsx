import { useEffect, useReducer, useState } from 'react'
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

type Props = { groupId: string; toolbarSlot: HTMLElement | null; open: boolean; onClose: () => void }

// Mounted inside a `relative` wrapper that holds the group content; shapes use that wrapper's coordinates.
export default function AnnotationToolkit({ groupId, toolbarSlot, open, onClose }: Props) {
  const [history, dispatch] = useReducer(reduce, emptyHistory)
  const [tool, setTool] = useState<ToolId>('pointer')
  const [color, setColor] = useState<string>(PALETTE[0].value)
  const [sizeIdx, setSizeIdx] = useState(1)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    dispatch({ t: 'reset' })
  }, [groupId])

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
            hasShapes={history.present.length > 0}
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
            onClose={onClose}
          />,
          toolbarSlot,
        )}
    </div>
  )
}
