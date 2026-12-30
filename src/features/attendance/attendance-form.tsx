import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { clearAttendance, loadRoster, saveAttendance, StaleRosterError } from './attendance-api'
import { countLabel, fieldId, firstError, toDraft, toEntries, type Draft, type Roster, type RowError } from './attendance-draft'
import { AttendanceRow } from './attendance-row'

type Props = {
  sessionId: string
  when: string
  cancelLabel: string
  onSaved: (notice: string) => void
  onCancel: () => void
  // True while closing would lose something: a request on its way, an edited list or an unread error.
  onHoldChange: (hold: boolean) => void
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Có lỗi xảy ra. Thử lại.')

export function AttendanceForm({ sessionId, when, cancelLabel, onSaved, onCancel, onHoldChange }: Props) {
  const [roster, setRoster] = useState<Roster | null>(null)
  const [draft, setDraft] = useState<Draft>({})
  const [rowError, setRowError] = useState<RowError | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [touched, setTouched] = useState(false)
  const [stale, setStale] = useState(false)

  const hold = pending || touched || (roster !== null && failure !== null)
  useEffect(() => {
    onHoldChange(hold)
    return () => onHoldChange(false)
  }, [hold, onHoldChange])

  const load = useCallback(async () => {
    setFailure(null)
    try {
      const next = await loadRoster(sessionId)
      setRoster(next)
      setDraft(toDraft(next))
      setRowError(null)
      setClearing(false)
      setTouched(false)
      setStale(false)
    } catch (error) {
      setFailure(messageOf(error))
    }
  }, [sessionId])
  useEffect(() => void load(), [load])

  const send = async (request: () => Promise<void>, notice: string) => {
    setFailure(null)
    setPending(true)
    try {
      await request()
      onSaved(notice)
    } catch (error) {
      setFailure(messageOf(error))
      setStale(error instanceof StaleRosterError)
    } finally {
      setPending(false)
    }
  }

  const save = ({ students, marked_at }: Roster) => {
    const wrong = firstError(students, draft)
    setRowError(wrong)
    if (wrong !== null) {
      document.getElementById(fieldId(wrong.studentId, wrong.field))?.focus()
      return
    }
    const entries = toEntries(students, draft)
    if (entries.length === 0) {
      setFailure('Cần ít nhất một em được tính trong buổi này.')
      return
    }
    void send(() => saveAttendance(sessionId, entries, marked_at), 'Đã lưu điểm danh.')
  }

  const hasStudents = roster !== null && roster.students.length > 0
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p className="text-muted-foreground">{when}</p>
        {hasStudents && <p className="font-medium tabular-nums">{countLabel(draft)}</p>}
      </div>
      {roster === null && failure === null && <p className="text-muted-foreground py-8 text-center text-sm">Đang tải danh sách…</p>}
      {roster !== null && !hasStudents && <p className="text-muted-foreground py-8 text-center text-sm">Lớp chưa có học viên.</p>}
      {hasStudents && (
        <>
          <ul className="divide-border mt-2 divide-y">
            {roster.students.map((student) => (
              <AttendanceRow
                key={student.id}
                student={student}
                row={draft[student.id]}
                error={rowError?.studentId === student.id ? rowError : null}
                disabled={pending}
                onChange={(row) => {
                  setTouched(true)
                  setDraft((current) => ({ ...current, [student.id]: row }))
                  setRowError((current) => (current?.studentId === student.id ? null : current))
                }}
              />
            ))}
          </ul>
          <p className="text-muted-foreground py-3 text-xs">Lý do nghỉ sẽ được in trong báo cáo học tập.</p>
        </>
      )}
      <div className="bg-background border-border sticky -bottom-5 -mx-5 -mb-5 space-y-3 border-t px-5 py-3">
        {failure !== null && (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            {failure}
          </p>
        )}
        {clearing && !stale && roster !== null ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-sm">Xoá điểm danh của buổi này?</p>
            <Button type="button" variant="outline" className="min-h-11" disabled={pending} autoFocus onClick={() => setClearing(false)}>
              Giữ lại
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              disabled={pending}
              onClick={() => void send(() => clearAttendance(sessionId, roster.marked_at), 'Đã xoá điểm danh.')}
            >
              {pending ? 'Đang xoá…' : 'Xoá'}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {roster !== null && roster.marked_at !== null && !stale && (
              <Button type="button" variant="ghost" className="text-destructive mr-auto min-h-11" disabled={pending} onClick={() => setClearing(true)}>
                Xoá điểm danh
              </Button>
            )}
            <Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={onCancel}>
              {cancelLabel}
            </Button>
            {(stale || (roster === null && failure !== null)) && (
              <Button type="button" className="min-h-11" onClick={() => void load()}>
                {stale ? 'Tải lại danh sách' : 'Thử lại'}
              </Button>
            )}
            {hasStudents && !stale && (
              <Button type="button" className="min-h-11" disabled={pending} onClick={() => save(roster)}>
                {pending ? 'Đang lưu…' : 'Lưu điểm danh'}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
