/**
 * Một dòng đề trong danh sách `/teacher/exams`.
 *
 * Bấm vào card/tên đề → thẳng trang chi tiết (sinh link & theo dõi). Mọi hành động khác
 * (sửa, mở/rút đề, xoá) gom vào menu 3 chấm — `stopPropagation` ở trigger lẫn content vì
 * `DropdownMenuContent` portal ra `document.body` nhưng vẫn bubble theo CÂY REACT (không
 * phải cây DOM) lên `onClick` của Card, nên thiếu nó là bấm menu item cũng bị điều hướng
 * theo card luôn.
 */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, MoreVertical, Pencil, Trash2 } from 'lucide-react'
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
import { PublishToggle } from '@/features/teacher/publish-toggle'
import type { TeacherExam } from '@/features/teacher/use-attempts'
import { useSetPublished } from '@/features/teacher/use-attempts'
import { cn } from '@/lib/utils'

type Props = {
  exam: TeacherExam
}

export function ExamRow({ exam }: Props) {
  const navigate = useNavigate()
  const setPublished = useSetPublished()
  const [publishConfirming, setPublishConfirming] = useState(false)
  const [deleteConfirming, setDeleteConfirming] = useState(false)

  const goToDetail = () => navigate(`/teacher/exams/${exam.id}/attempts`)

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={goToDetail}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          goToDetail()
        }
      }}
      className="cursor-pointer transition-colors hover:bg-muted/40"
    >
      <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="truncate font-medium">{exam.title}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {exam.is_published ? (
              <Badge variant="listening">Đang mở thi</Badge>
            ) : (
              // `is_published = false` là cách rút đề sau kỳ thi (§9). Token cũ thành vô
              // dụng ngay, nên phải thấy được ở đây.
              <Badge variant="muted">Đã đóng — token không dùng được</Badge>
            )}
            {exam.practice_enabled && <Badge variant="reading">Luyện tập: đang mở</Badge>}
          </div>
        </div>

        <DropdownMenu>
          {/*
            KHÔNG `asChild` qua `<Button>`: `button.tsx` là file đóng băng (dùng chung với
            `/t/:token`) và không bọc `React.forwardRef` — ở React 18, Radix gắn `ref` lên
            component hàm thường thì ref bị rớt, khiến trigger không định vị/mở được popup.
            Áp thẳng `buttonVariants` lên `DropdownMenuTrigger` (tự forward ref đúng) thay vì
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
            <DropdownMenuItem onClick={goToDetail}>
              <ArrowRight />
              Chi tiết
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to={`/teacher/exams/${exam.id}/edit`}>
                <Pencil />
                Xem &amp; sửa
              </Link>
            </DropdownMenuItem>
            {exam.is_published ? (
              <DropdownMenuItem onClick={() => setPublishConfirming(true)}>
                <EyeOff />
                Rút đề
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                disabled={setPublished.isPending}
                onClick={() => setPublished.mutate({ examId: exam.id, published: true })}
              >
                <Eye />
                {setPublished.isPending ? 'Đang mở…' : 'Mở đề'}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onClick={() => setDeleteConfirming(true)}>
              <Trash2 />
              Xoá đề
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardContent>

      {exam.is_published && publishConfirming && (
        <CardContent className="pt-0" onClick={(e) => e.stopPropagation()}>
          <PublishToggle
            examId={exam.id}
            published={exam.is_published}
            hideTrigger
            confirming={publishConfirming}
            onConfirmingChange={setPublishConfirming}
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
