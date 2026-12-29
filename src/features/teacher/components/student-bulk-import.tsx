import { useEffect, useMemo, useState } from 'react'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { parseStudentLines } from '../parse-student-lines'
import { useBulkAddStudents } from '../use-students'

const PLACEHOLDER = `Nguyễn Văn A
Lê Văn C, c@gmail.com
Phạm Thị D, HS004, d@gmail.com`

export type ImportDraft = 'empty' | 'unsaved' | 'saving'

type Props = {
  classId: string
  // For a dialog around this form: is there anything closing it would lose? Pass a stable function.
  onDraftChange?: (draft: ImportDraft) => void
}

export function StudentBulkImport({ classId, onDraftChange }: Props) {
  const [text, setText] = useState('')
  const [done, setDone] = useState<{ added: number; failed: { name: string; message: string }[] } | null>(null)
  const [doneFor, setDoneFor] = useState(classId)
  const bulkAdd = useBulkAddStudents()

  // The last result belongs to the class it was added to.
  if (classId !== doneFor) {
    setDoneFor(classId)
    setDone(null)
  }

  const parsed = useMemo(() => parseStudentLines(text), [text])
  const draft = bulkAdd.isPending ? 'saving' : text.trim() === '' ? 'empty' : 'unsaved'
  useEffect(() => onDraftChange?.(draft), [draft, onDraftChange])
  const canWrite = parsed.students.length > 0 && !bulkAdd.isPending

  return (
    <Card>
      <CardContent className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Thêm học viên</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Dành cho học viên <strong>mới</strong>, mỗi dòng một em: <code>Họ tên, email</code>. Có email là em đăng nhập được
            bằng Google ngay; chưa có thì cấp sau. Dán thẳng từ Excel cũng được.
          </p>
        </div>

        <Textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setDone(null)
          }}
          rows={6}
          placeholder={PLACEHOLDER}
          className="font-mono text-sm"
        />

        {parsed.issues.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
            {parsed.issues.map((issue, i) => (
              <li key={i}>
                {issue.line > 0 && <strong>Dòng {issue.line}: </strong>}
                {issue.message}
                {issue.raw && <span className="opacity-70"> — “{issue.raw}”</span>}
              </li>
            ))}
          </ul>
        )}

        {parsed.students.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">
              Sẽ thêm <strong className="text-foreground">{parsed.students.length}</strong> học
              viên:
            </p>
            <div className="max-h-40 overflow-y-auto rounded-lg border-[1.5px] border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Họ tên</TableHead>
                    <TableHead>Mã HS</TableHead>
                    <TableHead>Email</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsed.students.map((s) => (
                    <TableRow key={s.line}>
                      <TableCell>{s.fullName}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {s.studentCode ?? '—'}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{s.email ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {bulkAdd.isError && (
          <p className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
            {bulkAdd.error instanceof Error ? bulkAdd.error.message : 'Ghi thất bại.'}
          </p>
        )}
        {done !== null && (
          <p className="rounded-lg bg-success-soft p-4 text-sm text-success-soft-foreground">
            Đã thêm {done.added} học viên.
          </p>
        )}
        {done !== null && done.failed.length > 0 && (
          <ul role="alert" className="space-y-1 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
            {done.failed.map((f, i) => (
              <li key={i}>
                <strong>{f.name}</strong>: {f.message}
              </li>
            ))}
          </ul>
        )}

        <Button
          type="button"
          disabled={!canWrite}
          onClick={() => {
            bulkAdd.mutate({ classId, rows: parsed.students }, {
              onSuccess: (results) => {
                const rows = parsed.students.map((s, i) => ({ s, r: results[i] }))
                setDone({
                  added: rows.filter(({ r }) => r?.ok).length,
                  failed: rows
                    .filter(({ r }) => !r?.ok)
                    .map(({ s, r }) => ({ name: s.fullName, message: r?.message ?? 'Ghi thất bại.' })),
                })
                // Keep what was not saved, lines the parser rejected included, so it can be fixed and sent again.
                const lines = text.split(/\r?\n/)
                const keep = new Set(rows.filter(({ r }) => !r?.ok).map(({ s }) => s.line))
                for (const issue of parsed.issues) keep.add(issue.line)
                setText(lines.filter((_, i) => keep.has(i + 1)).join('\n'))
              },
            })
          }}
        >
          <Upload />
          {bulkAdd.isPending ? 'Đang thêm…' : `Thêm ${parsed.students.length || ''} học viên`}
        </Button>
      </CardContent>
    </Card>
  )
}
