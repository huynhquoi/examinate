import { useRef, useState, type FormEvent } from 'react'
import { NotebookPen, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { formatDateTime } from '../assignments/assignment-status'
import { ErrorNote } from '../components/error-note'
import { OverviewCard, QueryBlock } from '../overview/overview-card'
import { NOTE_MAX, useAddNote, useDeleteNote, useEditNote, useStudentNotes, type StudentNote } from './use-student-notes'

type FormProps = { label: string; initial?: string; onSave: (content: string) => Promise<unknown>; onCancel?: () => void }

// A failed save keeps the text, so nothing typed is lost.
function NoteForm({ label, initial = '', onSave, onCancel }: FormProps) {
  const [text, setText] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const content = text.trim()

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    // The save button is about to be disabled, which would drop the keyboard focus.
    e.currentTarget.querySelector('textarea')?.focus()
    setSaving(true)
    setError(null)
    try {
      await onSave(content)
      setText('')
    } catch (err) {
      setError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-2">
      <Textarea
        aria-label={label}
        placeholder="Ví dụ: cần luyện thêm Part 3"
        value={text}
        maxLength={NOTE_MAX}
        readOnly={saving}
        autoFocus={onCancel !== undefined}
        onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
        onChange={(e) => setText(e.target.value)}
      />
      <ErrorNote error={error} fallback="Không lưu được ghi chú." />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving || content === '' || content === initial}>
          {saving ? 'Đang lưu…' : 'Lưu ghi chú'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
            Huỷ
          </Button>
        )}
        <span className="text-muted-foreground ml-auto text-xs tabular-nums">
          {text.length}/{NOTE_MAX}
        </span>
      </div>
    </form>
  )
}

type ItemProps = { note: StudentNote; studentId: string; editing: boolean; onEditingChange: (editing: boolean) => void; onDeleted: () => void }

function NoteItem({ note, studentId, editing, onEditingChange, onDeleted }: ItemProps) {
  // The edit button mounts again when the form closes, and then takes the focus back.
  const [wasEdited, setWasEdited] = useState(false)
  const edit = useEditNote(studentId)
  const remove = useDeleteNote(studentId)

  const onDelete = async () => {
    if (remove.isPending || !window.confirm('Xoá ghi chú này?')) return
    try {
      await remove.mutateAsync(note.id)
      onDeleted()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không xoá được ghi chú.')
    }
  }

  return (
    <li className="border-border space-y-2 border-t pt-4">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <p className="text-muted-foreground min-w-0 text-xs leading-5 break-words">
          <span className="text-foreground font-medium">{note.author_name}</span> · {formatDateTime(note.created_at)}
          {note.updated_at !== note.created_at && ` · sửa ${formatDateTime(note.updated_at)}`}
        </p>
        {note.is_mine && !editing && (
          <div className="flex shrink-0 gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Sửa ghi chú lúc ${formatDateTime(note.created_at)}`}
              autoFocus={wasEdited}
              onClick={() => {
                setWasEdited(true)
                onEditingChange(true)
              }}
            >
              <Pencil aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Xoá ghi chú lúc ${formatDateTime(note.created_at)}`}
              aria-disabled={remove.isPending}
              onClick={() => void onDelete()}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        )}
      </div>
      {editing ? (
        <NoteForm
          label="Sửa ghi chú"
          initial={note.content}
          onSave={async (content) => {
            await edit.mutateAsync({ id: note.id, content })
            onEditingChange(false)
          }}
          onCancel={() => onEditingChange(false)}
        />
      ) : (
        <p className="text-sm break-words whitespace-pre-wrap">{note.content}</p>
      )}
    </li>
  )
}

export function StudentNotes({ studentId }: { studentId: string }) {
  const notes = useStudentNotes(studentId)
  const add = useAddNote(studentId)
  const [open, setOpen] = useState<StudentNote[]>([])
  const listRef = useRef<HTMLDivElement>(null)

  // A note deleted elsewhere stays on screen while its form is open, so the typed text is not lost.
  const withOpen = (rows: StudentNote[]) =>
    [...rows, ...open.filter(({ id }) => !rows.some((row) => row.id === id))].sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
    )

  return (
    <OverviewCard id="student-notes" title="Ghi chú" icon={NotebookPen}>
      <p className="text-muted-foreground mb-3 text-sm">
        Admin và giáo viên của lớp hiện tại đều đọc được. Học viên không thấy.
      </p>
      <NoteForm label="Ghi chú mới" onSave={add.mutateAsync} />
      <div ref={listRef} role="group" aria-label="Danh sách ghi chú" tabIndex={-1} className="mt-5 space-y-3 outline-none">
        {notes.data && notes.error && (
          <p role="alert" className="text-destructive text-sm">
            Không tải lại được danh sách, ghi chú bên dưới có thể là bản cũ.
          </p>
        )}
        <QueryBlock query={{ ...notes, error: notes.data ? null : notes.error }} fallback="Không tải được ghi chú.">
          {(rows) =>
            withOpen(rows).length === 0 ? (
              <p className="text-muted-foreground text-sm">Chưa có ghi chú nào.</p>
            ) : (
              <ul className="space-y-4">
                {withOpen(rows).map((note) => (
                  <NoteItem
                    key={note.id}
                    note={note}
                    studentId={studentId}
                    editing={open.some(({ id }) => id === note.id)}
                    onEditingChange={(editing) =>
                      setOpen((list) => [...list.filter(({ id }) => id !== note.id), ...(editing ? [note] : [])])
                    }
                    onDeleted={() => listRef.current?.focus()}
                  />
                ))}
              </ul>
            )
          }
        </QueryBlock>
      </div>
    </OverviewCard>
  )
}
