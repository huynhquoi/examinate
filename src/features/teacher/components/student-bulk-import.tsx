/**
 * Dán danh sách học sinh. CÓ PREVIEW TRƯỚC KHI GHI.
 *
 * Preview không phải để đẹp: dán 30 dòng rồi ghi thẳng vào DB, gõ sai một cột là
 * 30 hàng rác phải xoá tay (mà xoá thì vướng FK nếu đã sinh token). Cho GV nhìn
 * thấy máy hiểu gì trước khi bấm là rẻ hơn nhiều.
 */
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
Lê Văn C, HS003, TOEIC-01`

export function StudentBulkImport() {
  const [text, setText] = useState('')
  const [done, setDone] = useState<number | null>(null)
  const bulkAdd = useBulkAddStudents()

  // Parse lại mỗi lần gõ — hàm thuần, 500 dòng vẫn không đáng kể.
  const parsed = useMemo(() => parseStudentLines(text), [text])
  const canWrite = parsed.students.length > 0 && !bulkAdd.isPending

  return (
    <Card>
      <CardContent className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Dán danh sách</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Mỗi dòng một em: <code>Họ tên</code>, hoặc <code>Họ tên, mã HS</code>, hoặc{' '}
            <code>Họ tên, mã HS, lớp</code>. Dán trực tiếp từ Excel cũng được.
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

        {/* PREVIEW: máy hiểu gì, trước khi ghi. */}
        {parsed.students.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">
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
            Đã thêm {done} học sinh.
          </p>
        )}

        <Button
          type="button"
          disabled={!canWrite}
          onClick={() => {
            bulkAdd.mutate(parsed.students, {
              onSuccess: (count) => {
                setDone(count)
                setText('')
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
