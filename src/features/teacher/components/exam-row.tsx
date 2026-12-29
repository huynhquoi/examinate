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
import { reviewNote, type ExamReviewStatus } from '@/features/teacher/exams/use-exam-review-status'
import type { TeacherExam } from '@/features/teacher/use-exams'
import { useSetExamDisabled } from '@/features/teacher/use-exams'
import { cn } from '@/lib/utils'

export const EXAM_TABLE_COLUMNS = 6

function formatDate(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

type Props = {
  exam: TeacherExam
  review: ExamReviewStatus | undefined
  selected: boolean
  onToggle: () => void
}

export function ExamRow({ exam, review, selected, onToggle }: Props) {
  const navigate = useNavigate()
  const setExamDisabled = useSetExamDisabled()
  const [visibilityConfirming, setVisibilityConfirming] = useState(false)
  const [deleteConfirming, setDeleteConfirming] = useState(false)

  const editPath = `/admin/exams/${exam.id}/edit`

  return (
    <Fragment>
      <TableRow data-state={selected ? 'selected' : undefined}>
        <TableCell className="w-0">
          <input
            type="checkbox"
            aria-label={`Chọn ${exam.title}`}
            checked={selected}
            onChange={onToggle}
            className="accent-primary block size-4 pointer-coarse:size-5"
          />
        </TableCell>
        <TableCell className="max-w-72">
          <Link to={editPath} className="-my-1.5 block truncate py-1.5 font-medium hover:underline">
            {exam.title}
          </Link>
          {review && <p className="text-muted-foreground text-xs">{reviewNote(review)}</p>}
        </TableCell>
        <TableCell>
          {exam.is_disabled ? (
            <Badge variant="muted">Đã ẩn</Badge>
          ) : (
            <Badge variant="success">Đang hiện</Badge>
          )}
        </TableCell>
        <TableCell className="text-muted-foreground tabular-nums">{formatDate(exam.created_at)}</TableCell>
        <TableCell className="min-w-48 whitespace-normal">
          <ExamTagChips examId={exam.id} assigned={exam.tags} compact />
        </TableCell>
        <TableCell className="w-0 text-right">
          <DropdownMenu>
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
                  variant="destructive"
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
