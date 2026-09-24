/**
 * Một dòng đề trong danh sách `/teacher/exams`.
 *
 * Bấm vào card/tên đề → thẳng trang sửa đề (không còn trang "chi tiết" riêng — đường
 * thi đã gỡ, không còn gì để theo dõi ngoài nội dung đề). Ẩn/hiện và xoá gom vào menu
 * 3 chấm — `stopPropagation` ở trigger lẫn content vì `DropdownMenuContent` portal ra
 * `document.body` nhưng vẫn bubble theo CÂY REACT (không phải cây DOM) lên `onClick`
 * của Card, nên thiếu nó là bấm menu item cũng bị điều hướng theo card luôn.
 */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, MoreVertical, Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DeleteExamButton } from '@/features/teacher/delete/delete-exam-button'
import { ExamVisibilityToggle } from '@/features/teacher/components/exam-visibility-toggle'
import type { TeacherExam } from '@/features/teacher/use-exams'
import { useSetExamDisabled } from '@/features/teacher/use-exams'
import { cn } from '@/lib/utils'

type Props = {
  exam: TeacherExam
}

export function ExamRow({ exam }: Props) {
  const navigate = useNavigate()
  const setExamDisabled = useSetExamDisabled()
  // Chỉ mở khi đề ĐANG ẨN — bấm "Hiện đề" cần xác nhận (xem `exam-visibility-toggle.tsx`).
  // "Ẩn đề" không nguy hiểm nên đi thẳng, không qua state này.
  const [visibilityConfirming, setVisibilityConfirming] = useState(false)
  const [deleteConfirming, setDeleteConfirming] = useState(false)

  const goToEdit = () => navigate(`/teacher/exams/${exam.id}/edit`)

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={goToEdit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          goToEdit()
        }
      }}
      className="cursor-pointer transition-colors hover:bg-muted/40"
    >
      <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="truncate font-medium">{exam.title}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {exam.is_disabled ? (
              <Badge variant="muted">Đã ẩn</Badge>
            ) : (
              <Badge variant="listening">Đang hiện</Badge>
            )}
            {exam.tags.map((tag) => (
              <Badge key={tag.id} variant="muted">
                {tag.name}
              </Badge>
            ))}
          </div>
        </div>

        <Link
          to={`/teacher/exams/${exam.id}/edit`}
          onClick={(e) => e.stopPropagation()}
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
        >
          <Pencil />
          Sửa
        </Link>

        <DropdownMenu>
          {/*
            KHÔNG `asChild` qua `<Button>`: `button.tsx` là file đóng băng và không bọc
            `React.forwardRef` — ở React 18, Radix gắn `ref` lên component hàm thường
            thì ref bị rớt, khiến trigger không định vị/mở được popup. Áp thẳng
            `buttonVariants` lên `DropdownMenuTrigger` (tự forward ref đúng) thay vì
            sửa file đóng băng.
          */}
          <DropdownMenuTrigger
            type="button"
            aria-label="Hành động khác"
            className={cn(buttonVariants({ variant: 'outline', size: 'icon' }))}
            onClick={(e) => e.stopPropagation()}
          >
            <MoreVertical />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
            {exam.is_disabled ? (
              <DropdownMenuItem onClick={() => setVisibilityConfirming(true)}>
                <Eye />
                Hiện đề
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                disabled={setExamDisabled.isPending}
                onClick={() => setExamDisabled.mutate({ examId: exam.id, disabled: true })}
              >
                <EyeOff />
                {setExamDisabled.isPending ? 'Đang ẩn…' : 'Ẩn đề'}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onClick={() => setDeleteConfirming(true)}>
              <Trash2 />
              Xoá đề
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardContent>

      {visibilityConfirming && (
        <CardContent className="pt-0" onClick={(e) => e.stopPropagation()}>
          <ExamVisibilityToggle
            examId={exam.id}
            disabled={exam.is_disabled}
            hideTrigger
            confirming={visibilityConfirming}
            onConfirmingChange={setVisibilityConfirming}
          />
        </CardContent>
      )}
      {deleteConfirming && (
        <CardContent className="pt-0" onClick={(e) => e.stopPropagation()}>
          <DeleteExamButton
            examId={exam.id}
            examTitle={exam.title}
            hideTrigger
            confirming={deleteConfirming}
            onConfirmingChange={setDeleteConfirming}
          />
        </CardContent>
      )}
    </Card>
  )
}
