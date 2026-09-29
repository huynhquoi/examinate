/**
 * Một dòng đề trong bảng `/teacher/exams`.
 *
 * TÊN ĐỀ là link sang trang sửa (cùng kiểu "tên là link" của `student-row.tsx`) —
 * KHÔNG bắt click cả dòng: dòng có ô tag bấm được và menu 3 chấm, click cả dòng thì
 * mọi thứ bấm được bên trong phải `stopPropagation` (và `DropdownMenuContent`/
 * `PopoverContent` portal ra `document.body` nhưng vẫn bubble theo CÂY REACT, nên rất
 * dễ sót). Sửa, ẩn/hiện và xoá gom vào menu 3 chấm.
 *
 * Xác nhận "Hiện đề"/"Xoá đề" mở thành một dòng phụ trải hết các cột ngay dưới dòng đề —
 * mở cái này thì đóng cái kia, không để hai khung xác nhận chồng nhau.
 */
import { Fragment, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, MoreVertical, Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { TableCell, TableRow } from '@/components/ui/table'
import { DeleteExamButton } from '@/features/teacher/delete/delete-exam-button'
import { ExamTagChips } from '@/features/teacher/components/exam-tag-chips'
import { ExamVisibilityToggle } from '@/features/teacher/components/exam-visibility-toggle'
import type { TeacherExam } from '@/features/teacher/use-exams'
import { useSetExamDisabled } from '@/features/teacher/use-exams'
import { cn } from '@/lib/utils'

/** Số cột của bảng — cho `colSpan` của dòng xác nhận. Đổi cột ở `routes/teacher/exams.tsx` thì đổi cả đây. */
export const EXAM_TABLE_COLUMNS = 5

function formatDate(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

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

  const editPath = `/teacher/exams/${exam.id}/edit`

  return (
    <Fragment>
      <TableRow>
        <TableCell className="max-w-72">
          <Link to={editPath} className="block truncate font-medium hover:underline">
            {exam.title}
          </Link>
        </TableCell>
        <TableCell>
          {exam.is_disabled ? (
            <Badge variant="muted">Đã ẩn</Badge>
          ) : (
            <Badge variant="listening">Đang hiện</Badge>
          )}
        </TableCell>
        <TableCell className="text-muted-foreground tabular-nums">{formatDate(exam.created_at)}</TableCell>
        <TableCell className="min-w-48 whitespace-normal">
          <ExamTagChips examId={exam.id} assigned={exam.tags} compact />
        </TableCell>
        <TableCell className="w-0 text-right">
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
              className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }))}
            >
              <MoreVertical />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => navigate(editPath)}>
                <Pencil />
                Sửa
              </DropdownMenuItem>
              {exam.is_disabled ? (
                <DropdownMenuItem
                  onClick={() => {
                    setDeleteConfirming(false)
                    setVisibilityConfirming(true)
                  }}
                >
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
              <DropdownMenuItem
                variant="destructive"
                onClick={() => {
                  setVisibilityConfirming(false)
                  setDeleteConfirming(true)
                }}
              >
                <Trash2 />
                Xoá đề
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </TableCell>
      </TableRow>

      {(visibilityConfirming || deleteConfirming) && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={EXAM_TABLE_COLUMNS} className="whitespace-normal">
            {visibilityConfirming && (
              <ExamVisibilityToggle
                examId={exam.id}
                disabled={exam.is_disabled}
                hideTrigger
                confirming={visibilityConfirming}
                onConfirmingChange={setVisibilityConfirming}
              />
            )}
            {deleteConfirming && (
              <DeleteExamButton
                examId={exam.id}
                examTitle={exam.title}
                hideTrigger
                confirming={deleteConfirming}
                onConfirmingChange={setDeleteConfirming}
              />
            )}
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  )
}
