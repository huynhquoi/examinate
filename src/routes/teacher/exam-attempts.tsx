/**
 * Sinh link hàng loạt + theo dõi lớp đang thi.
 *
 * Đây là màn hình GV dùng nhiều nhất trong một buổi thi: sinh 30 link, dán vào Zalo,
 * rồi ngồi xem bảng tự cập nhật.
 */
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PublishToggle } from '@/features/teacher/publish-toggle'
import { AttemptStatusTable } from '@/features/teacher/components/attempt-status-table'
import { StudentPicker } from '@/features/teacher/components/student-picker'
import { TokenLinkList } from '@/features/teacher/components/token-link-list'
import {
  EXPIRY_PRESETS,
  useAttempts,
  useCreateAttempts,
  useDeleteAttempt,
  useExams,
} from '@/features/teacher/use-attempts'
import { useStudents } from '@/features/teacher/use-students'

export function TeacherExamAttempts() {
  const { examId } = useParams<{ examId: string }>()
  const exams = useExams()
  const students = useStudents()
  const attempts = useAttempts(examId ?? null)
  const createAttempts = useCreateAttempts(examId ?? null)
  const deleteAttempt = useDeleteAttempt(examId ?? null)

  const [selected, setSelected] = useState<Set<string>>(new Set())
  // Mặc định NGẮN NHẤT (1 giờ). GV phải chủ động chọn dài hơn — §9.
  const [hours, setHours] = useState<number>(EXPIRY_PRESETS[0].hours)

  const exam = exams.data?.find((e) => e.id === examId)
  const alreadyHave = useMemo(
    () => new Set((attempts.data ?? []).map((a) => a.student?.id).filter((id): id is string => !!id)),
    [attempts.data],
  )

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <Link to="/teacher/exams" className="text-muted-foreground text-xs hover:underline">
            ← Đề thi
          </Link>
          <h1 className="text-lg font-semibold">{exam?.title ?? 'Đề thi'}</h1>
        </div>
        <div className="flex items-center gap-3">
          {attempts.data && (
            <p className="text-muted-foreground text-sm">{attempts.data.length} lượt</p>
          )}
          <Link
            to={`/teacher/exams/${examId}/results`}
            className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm font-medium"
          >
            Bảng điểm
          </Link>
        </div>
      </div>

      {/*
        Cảnh báo kèm LỐI RA. Nói "link sẽ không mở được" mà không cho chỗ mở đề thì GV
        phải vào Studio sửa tay — đó là bug, không phải cảnh báo.
      */}
      {exam && !exam.is_published && (
        <div className="bg-destructive/10 space-y-2 rounded-lg p-3">
          <p className="text-destructive text-sm">
            Đề này chưa mở (<code>is_published = false</code>) — link sinh ra sẽ không vào được.
            Đề mới nhập luôn ở trạng thái này.
          </p>
          <PublishToggle examId={examId ?? ''} published={false} />
        </div>
      )}

      {exam?.is_published === true && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-emerald-700 dark:text-emerald-400">Đề đang mở — link dùng được.</p>
          <PublishToggle
            examId={examId ?? ''}
            published
            inProgressCount={
              attempts.data?.filter((a) => a.status === 'in_progress').length ?? 0
            }
          />
        </div>
      )}

      {students.data && students.data.length === 0 && (
        <p className="border-border bg-card rounded-xl border p-6 text-center text-sm">
          Chưa có học sinh nào.{' '}
          <Link to="/teacher/students" className="underline">
            Thêm học sinh trước
          </Link>
          .
        </p>
      )}

      {students.data && students.data.length > 0 && (
        <>
          <StudentPicker
            students={students.data}
            alreadyHave={alreadyHave}
            selected={selected}
            onChange={setSelected}
          />

          <section className="border-border bg-card flex flex-wrap items-end gap-3 rounded-xl border p-4">
            <label className="space-y-1">
              <span className="block text-xs font-medium">Link hết hạn sau</span>
              <select
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                className="border-border rounded-lg border bg-transparent px-3 py-2 text-sm"
              >
                {EXPIRY_PRESETS.map((p) => (
                  <option key={p.hours} value={p.hours}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              disabled={selected.size === 0 || createAttempts.isPending}
              onClick={() =>
                createAttempts.mutate(
                  { studentIds: [...selected], hours },
                  { onSuccess: () => setSelected(new Set()) },
                )
              }
              className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              {createAttempts.isPending
                ? 'Đang sinh…'
                : `Sinh ${selected.size || ''} link`}
            </button>

            <p className="text-muted-foreground text-xs">
              Hết hạn chỉ chặn việc MỞ link. Em nào đã bắt đầu thì vẫn làm hết giờ của mình.
            </p>
          </section>
        </>
      )}

      {createAttempts.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {createAttempts.error instanceof Error ? createAttempts.error.message : 'Sinh link thất bại.'}
        </p>
      )}
      {deleteAttempt.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {deleteAttempt.error instanceof Error ? deleteAttempt.error.message : 'Xoá thất bại.'}
        </p>
      )}

      {attempts.data && attempts.data.length > 0 && (
        <>
          <TokenLinkList attempts={attempts.data} />
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold">Theo dõi</h2>
              <p className="text-muted-foreground text-xs">Tự cập nhật mỗi 30 giây</p>
            </div>
            <AttemptStatusTable
              attempts={attempts.data}
              onDelete={(a) => deleteAttempt.mutate({ id: a.id, status: a.status })}
              deleting={deleteAttempt.isPending}
            />
          </div>
        </>
      )}
    </div>
  )
}
