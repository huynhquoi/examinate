/**
 * Dán danh sách học sinh. CÓ PREVIEW TRƯỚC KHI GHI.
 *
 * Preview không phải để đẹp: dán 30 dòng rồi ghi thẳng vào DB, gõ sai một cột là
 * 30 hàng rác phải xoá tay (mà xoá thì vướng FK nếu đã sinh token). Cho GV nhìn
 * thấy máy hiểu gì trước khi bấm là rẻ hơn nhiều.
 */
import { useMemo, useState } from 'react'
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
    <section className="border-border bg-card space-y-3 rounded-xl border p-4">
      <div>
        <h2 className="text-sm font-semibold">Dán danh sách</h2>
        <p className="text-muted-foreground mt-0.5 text-xs">
          Mỗi dòng một em: <code>Họ tên</code>, hoặc <code>Họ tên, mã HS</code>, hoặc{' '}
          <code>Họ tên, mã HS, lớp</code>. Dán trực tiếp từ Excel cũng được.
        </p>
      </div>

      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setDone(null)
        }}
        rows={6}
        placeholder={PLACEHOLDER}
        className="border-border focus-visible:ring-ring w-full rounded-lg border p-3 font-mono text-xs focus-visible:ring-2 focus-visible:outline-none"
      />

      {parsed.issues.length > 0 && (
        <ul className="bg-destructive/10 text-destructive space-y-1 rounded-lg p-3 text-xs">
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
          <p className="text-muted-foreground text-xs">
            Sẽ thêm <strong className="text-foreground">{parsed.students.length}</strong> học sinh:
          </p>
          <div className="border-border max-h-40 overflow-y-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-muted-foreground sticky top-0">
                <tr>
                  <th className="p-1.5 text-left font-medium">Họ tên</th>
                  <th className="p-1.5 text-left font-medium">Mã HS</th>
                  <th className="p-1.5 text-left font-medium">Lớp</th>
                </tr>
              </thead>
              <tbody>
                {parsed.students.map((s) => (
                  <tr key={s.line} className="border-border border-t">
                    <td className="p-1.5">{s.fullName}</td>
                    <td className="text-muted-foreground p-1.5">{s.studentCode ?? '—'}</td>
                    <td className="text-muted-foreground p-1.5">{s.classLabel ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {bulkAdd.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-xs">
          {bulkAdd.error instanceof Error ? bulkAdd.error.message : 'Ghi thất bại.'}
        </p>
      )}
      {done !== null && (
        <p className="rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">
          Đã thêm {done} học sinh.
        </p>
      )}

      <button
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
        className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
      >
        {bulkAdd.isPending ? 'Đang thêm…' : `Thêm ${parsed.students.length || ''} học sinh`}
      </button>
    </section>
  )
}
