import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toolbarButton } from '../toolbar-styles'
import { noteExcerpt } from './note-plain-text'
import type { Note } from './notebook-types'

type Props = { notes: Note[]; onOpen: (note: Note) => void; onDelete: (note: Note) => void }

export function NotebookList({ notes, onOpen, onDelete }: Props) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  if (notes.length === 0) {
    return <p className="text-muted-foreground py-8 text-center text-sm">Chưa có ghi chú nào cho đề này</p>
  }

  return (
    <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
      {notes.map((n) => (
        <li key={n.questionId} className="border-border rounded-lg border">
          <div className="flex items-start gap-1 p-1">
            <button
              type="button"
              onClick={() => onOpen(n)}
              className="hover:bg-accent focus-visible:ring-ring/60 min-w-0 flex-1 rounded-md p-2 text-left focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="block text-xs font-semibold">
                Part {n.part} · Câu {n.questionNo}
              </span>
              <span className="text-muted-foreground block text-sm break-words">{noteExcerpt(n.content)}</span>
            </button>
            <button
              type="button"
              title="Xoá ghi chú"
              aria-label={`Xoá ghi chú câu ${n.questionNo}`}
              onClick={() => setConfirmingId(n.questionId)}
              className={toolbarButton}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
          {confirmingId === n.questionId && (
            <div className="border-border flex items-center justify-end gap-2 border-t p-2 text-sm">
              <span className="mr-auto">Xoá ghi chú này?</span>
              <Button type="button" size="sm" variant="outline" onClick={() => setConfirmingId(null)}>
                Không
              </Button>
              <Button type="button" size="sm" variant="destructive" onClick={() => onDelete(n)}>
                Xoá
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
