import { useEffect, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { toolbarButton } from '../toolbar-styles'
import { NoteEditor } from './note-editor'
import { isNotebookBeside } from './notebook-layout'
import { NotebookList } from './notebook-list'
import { NotebookQuestionPicker } from './notebook-question-picker'
import type { NoteTarget, SaveStatus } from './notebook-types'
import { useExamNotes } from './use-exam-notes'
import { usePanelFocus } from './use-panel-focus'
import { useUnsavedNoteGuard } from './use-unsaved-note-guard'

const TABS = [
  { id: 'note', label: 'Ghi chú' },
  { id: 'list', label: 'Sổ' },
] as const

type Props = {
  examId: string
  group: { id: string; part: number }
  questions: Array<{ id: string; question_no: number }>
  open: boolean
  onClose: () => void
}

export default function TeacherNotebook({ examId, group, questions, open, onClose }: Props) {
  const { load, notes, saveStatus, change, flush, reload } = useExamNotes(examId)
  const leaveDialog = useUnsavedNoteGuard(saveStatus.kind)
  const panelRef = usePanelFocus(open)
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('note')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pinned, setPinned] = useState<{ groupId: string; target: NoteTarget } | null>(null)

  const current = questions.find((q) => q.id === selectedId) ?? questions[0]
  // A pinned note only outlives its group's step: moving on returns to the question on screen.
  const pinnedTarget = pinned?.groupId === group.id ? pinned.target : null
  const target: NoteTarget = pinnedTarget ?? {
    questionId: current.id,
    part: group.part,
    questionNo: current.question_no,
  }

  useEffect(() => {
    void flush()
  }, [flush, target.questionId, tab, open])

  function openNote(note: NoteTarget) {
    const inGroup = questions.some((q) => q.id === note.questionId)
    if (inGroup) setSelectedId(note.questionId)
    setPinned(inGroup ? null : { groupId: group.id, target: note })
    setTab('note')
  }

  const context = `Part ${target.part} · Câu ${target.questionNo}`

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !isNotebookBeside()) onClose()
      }}
      aria-label="Sổ ghi chú"
      hidden={!open}
      className="border-border bg-card outline-none flex flex-col gap-3 border p-3 max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-50 max-xl:w-full max-xl:shadow-lg sm:max-xl:w-96 xl:sticky xl:top-0 xl:h-[calc(100dvh-7rem)] xl:self-start xl:rounded-xl xl:shadow-sm [&[hidden]]:hidden"
    >
      <div className="flex items-center gap-2">
        <h2 className="font-bold">Ghi chú</h2>
        <SaveIndicator status={saveStatus} onRetry={() => void flush()} />
        <button type="button" title="Đóng sổ" aria-label="Đóng sổ" onClick={onClose} className={cn(toolbarButton, 'ml-auto')}>
          <X className="size-4" />
        </button>
      </div>

      <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'focus-visible:ring-ring/60 min-h-8 rounded-md text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none pointer-coarse:min-h-11',
              tab === t.id ? 'bg-card shadow-sm' : 'text-muted-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {load.status === 'loading' && <Loader2 className="text-muted-foreground mx-auto my-8 size-5 animate-spin" />}
      {load.status === 'error' && (
        <div role="alert" className="space-y-2 py-6 text-center text-sm">
          <p>{load.message}</p>
          <Button type="button" size="sm" variant="outline" onClick={reload}>
            Thử lại
          </Button>
        </div>
      )}

      {load.status === 'ready' && tab === 'note' && (
        <>
          <div className="flex min-h-8 items-center justify-between gap-2">
            <p className="text-sm font-semibold">{context}</p>
            {pinnedTarget && (
              <Button type="button" size="sm" variant="outline" onClick={() => setPinned(null)}>
                Về câu đang làm
              </Button>
            )}
          </div>
          {!pinnedTarget && questions.length > 1 && (
            <NotebookQuestionPicker
              questions={questions}
              selectedId={current.id}
              hasNote={(id) => notes.has(id)}
              onSelect={setSelectedId}
            />
          )}
          <NoteEditor
            key={target.questionId}
            label={`Ghi chú ${context}`}
            initialContent={notes.get(target.questionId)?.content ?? null}
            onChange={(content) => change(target, content)}
          />
        </>
      )}

      {load.status === 'ready' && tab === 'list' && (
        <NotebookList
          notes={[...notes.values()].sort((a, b) => a.questionNo - b.questionNo)}
          onOpen={openNote}
          onDelete={(n) => {
            change(n, null)
            void flush()
          }}
        />
      )}
      <LeaveAttemptConfirmDialog {...leaveDialog} description="Có ghi chú chưa lưu được. Thoát bây giờ là mất phần đó." />
    </aside>
  )
}

function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status.kind === 'error') {
    return (
      <span role="alert" className="text-destructive flex items-center gap-2 text-xs">
        {status.message}
        <button type="button" onClick={onRetry} className="font-semibold underline">
          Thử lại
        </button>
      </span>
    )
  }
  return (
    <span role="status" className="text-muted-foreground text-xs">
      {status.kind === 'saving' ? 'Đang lưu…' : status.kind === 'saved' ? 'Đã lưu' : ''}
    </span>
  )
}
