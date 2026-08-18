/**
 * Quản link lớp + theo dõi lớp đang thi.
 *
 * Đây là màn hình GV dùng nhiều nhất trong một buổi thi: tạo một link, dán vào Zalo,
 * rồi ngồi xem bảng tự cập nhật.
 *
 * ─── ĐƯỜNG "SINH LINK TỪNG EM" ĐÃ BỎ ───────────────────────────────────────
 *
 * Trước đây trang này chọn N học sinh rồi sinh N attempt sẵn, mỗi em một link. Link
 * `max_uses = 1` làm được đúng việc đó mà không cần một đường code thứ hai. Nếu phiên
 * sau thấy cần dựng lại, đọc quyết định #4 và #6 trong biên bản brainstorm
 * `plans/reports/brainstorm-260805-1422-class-join-links.md` trước.
 */
import { ArrowLeft, TriangleAlert } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PublishToggle } from '@/features/teacher/publish-toggle'
import { AttemptStatusTable } from '@/features/teacher/components/attempt-status-table'
import { PracticeToggle } from '@/features/teacher/components/practice-toggle'
import { CreateLinkForm } from '@/features/teacher/components/create-link-form'
import { ExamLinkList } from '@/features/teacher/components/exam-link-list'
import { useAttempts, useDeleteAttempt, useExams } from '@/features/teacher/use-attempts'
import {
  useBlockLink,
  useCreateLink,
  useDeleteLink,
  useExamLinks,
  useReopenLink,
} from '@/features/teacher/use-exam-links'
import { useStudents } from '@/features/teacher/use-students'

const errorText = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback

export function TeacherExamAttempts() {
  const { examId } = useParams<{ examId: string }>()
  const exams = useExams()
  const students = useStudents()
  const attempts = useAttempts(examId ?? null)
  const links = useExamLinks(examId ?? null)
  const createLink = useCreateLink(examId ?? null)
  const blockLink = useBlockLink(examId ?? null)
  const reopenLink = useReopenLink(examId ?? null)
  const deleteLink = useDeleteLink(examId ?? null)
  const deleteAttempt = useDeleteAttempt(examId ?? null)

  const exam = exams.data?.find((e) => e.id === examId)
  const hasRoster = students.data !== undefined && students.data.length > 0

  const failures = [
    errorOf(createLink.error, createLink.isError, 'Tạo link thất bại.'),
    errorOf(blockLink.error, blockLink.isError, 'Chặn link thất bại.'),
    errorOf(reopenLink.error, reopenLink.isError, 'Mở lại link thất bại.'),
    errorOf(deleteLink.error, deleteLink.isError, 'Xoá link thất bại.'),
    errorOf(deleteAttempt.error, deleteAttempt.isError, 'Xoá lượt thi thất bại.'),
  ].filter((m): m is string => m !== null)

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="space-y-1">
          <Link
            to="/teacher/exams"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline"
          >
            <ArrowLeft className="size-3" />
            Đề thi
          </Link>
          <h1 className="text-lg font-semibold">{exam?.title ?? 'Đề thi'}</h1>
        </div>
        <div className="flex items-center gap-4">
          {attempts.data && (
            <p className="text-sm text-muted-foreground">{attempts.data.length} lượt</p>
          )}
          <Button asChild variant="outline" size="sm">
            <Link to={`/teacher/exams/${examId}/results`}>Bảng điểm</Link>
          </Button>
        </div>
      </div>

      {/*
        Cảnh báo kèm LỐI RA. Nói "link sẽ không mở được" mà không cho chỗ mở đề thì GV
        phải vào Studio sửa tay — đó là bug, không phải cảnh báo.
      */}
      {exam && !exam.is_published && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="space-y-3">
            <p className="flex items-start gap-1.5 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <span>
                Đề này chưa mở (<code>is_published = false</code>) — link tạo ra sẽ không vào
                được. Đề mới nhập luôn ở trạng thái này.
              </span>
            </p>
            <PublishToggle examId={examId ?? ''} published={false} />
          </CardContent>
        </Card>
      )}

      {exam?.is_published === true && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="success">Đề đang mở — link dùng được</Badge>
          <PublishToggle
            examId={examId ?? ''}
            published
            inProgressCount={attempts.data?.filter((a) => a.status === 'in_progress').length ?? 0}
          />
        </div>
      )}

      {exam && (
        <PracticeToggle
          examId={examId ?? ''}
          practiceEnabled={exam.practice_enabled}
          isPublished={exam.is_published}
        />
      )}

      {/*
        Roster giờ là ĐIỀU KIỆN để join được, không còn là bước tuỳ chọn: học sinh nhập
        họ tên và tên đó phải khớp một hàng trong `students`. Không có em nào trong danh
        sách thì link tạo ra không ai vào được.
      */}
      {students.data && students.data.length === 0 && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="space-y-1">
            <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
              <TriangleAlert className="size-4" />
              Chưa có học sinh nào trong danh sách.
            </p>
            <p className="text-sm text-destructive">
              Học sinh vào bài bằng cách nhập họ tên, và tên phải khớp danh sách này — nên link
              tạo lúc này sẽ không ai vào được.{' '}
              <Link to="/teacher/students" className="font-medium underline">
                Thêm học sinh trước
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      )}

      {hasRoster && (
        <CreateLinkForm
          students={students.data ?? []}
          pending={createLink.isPending}
          onCreate={(input) => createLink.mutate(input)}
        />
      )}

      {failures.map((msg) => (
        <p key={msg} className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          {msg}
        </p>
      ))}

      {links.data && (
        <ExamLinkList
          links={links.data}
          onBlock={(id) => blockLink.mutate(id)}
          onReopen={(id, hours) => reopenLink.mutate({ linkId: id, hours })}
          onDelete={(id) => deleteLink.mutate(id)}
          busy={blockLink.isPending || reopenLink.isPending || deleteLink.isPending}
        />
      )}

      {attempts.data && attempts.data.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Theo dõi</h2>
            <p className="text-xs text-muted-foreground">Tự cập nhật mỗi 30 giây</p>
          </div>
          <AttemptStatusTable
            attempts={attempts.data}
            onDelete={(a) => deleteAttempt.mutate({ id: a.id, status: a.status })}
            deleting={deleteAttempt.isPending}
          />
        </div>
      )}
    </div>
  )
}

function errorOf(error: unknown, isError: boolean, fallback: string): string | null {
  return isError ? errorText(error, fallback) : null
}
