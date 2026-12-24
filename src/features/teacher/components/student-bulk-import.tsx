import { useMemo, useState } from 'react'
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
Trần Thị B, HS002
Lê Văn C, c@gmail.com
Phạm Thị D, HS004, TOEIC-01, d@gmail.com`

export function StudentBulkImport() {
  const [text, setText] = useState('')
  const [done, setDone] = useState<{ added: number; failed: { name: string; message: string }[] } | null>(null)
  const bulkAdd = useBulkAddStudents()

  const parsed = useMemo(() => parseStudentLines(text), [text])
  const canWrite = parsed.students.length > 0 && !bulkAdd.isPending

  return (
    <Card>
      <CardContent className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Dán danh sách</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Dành cho học viên <strong>mới</strong>, mỗi dòng một em: <code>Họ tên</code>, hoặc <code>Họ tên, mã HS</code>, hoặc{' '}
            <code>Họ tên, mã HS, lớp</code>. Thêm email ở cột nào cũng được để cấp luôn tài khoản Google. Dán trực tiếp
            từ Excel cũng được.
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
              sinh:
            </p>
            <div className="max-h-40 overflow-y-auto rounded-lg border-[1.5px] border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Họ tên</TableHead>
                    <TableHead>Mã HS</TableHead>
                    <TableHead>Lớp</TableHead>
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
                      <TableCell className="text-muted-foreground">
                        {s.classLabel ?? '—'}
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
            Đã thêm {done.added} học sinh.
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
            bulkAdd.mutate(parsed.students, {
              onSuccess: (results) => {
                const rows = parsed.students.map((s, i) => ({ s, r: results[i] }))
                setDone({
                  added: rows.filter(({ r }) => r?.ok).length,
                  failed: rows
                    .filter(({ r }) => !r?.ok)
                    .map(({ s, r }) => ({ name: s.fullName, message: r?.message ?? 'Ghi thất bại.' })),
                })
                // Keep the failed lines so they can be fixed and sent again.
                const lines = text.split(/\r?\n/)
                setText(rows.filter(({ r }) => !r?.ok).map(({ s }) => lines[s.line - 1]).join('\n'))
              },
            })
          }}
        >
          <Upload />
          {bulkAdd.isPending ? 'Đang thêm…' : `Thêm ${parsed.students.length || ''} học sinh`}
        </Button>
      </CardContent>
    </Card>
  )
}
