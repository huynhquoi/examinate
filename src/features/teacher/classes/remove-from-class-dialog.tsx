import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import { useIsAdmin } from '../staff-role'
import { useRemoveFromClass, type ClassProgressRow } from '../use-classes'

type Props = { classId: string; students: ClassProgressRow[]; onRemoved: () => void; onClose: () => void }

export function RemoveFromClassDialog({ classId, students, onRemoved, onClose }: Props) {
  // The list behind can refetch while this is open; the people being removed stay the ones that were ticked.
  const [people] = useState(students)
  const isAdmin = useIsAdmin()
  const remove = useRemoveFromClass()

  const run = () => remove.mutate({ classId, studentIds: people.map((p) => p.student_id) }, { onSuccess: onRemoved })

  return (
    <DialogFrame
      open
      onOpenChange={(open) => !open && !remove.isPending && onClose()}
      title={`Đưa ${people.length} học viên ra khỏi lớp?`}
    >
      <div className="space-y-4">
        <ul className="border-border max-h-40 overflow-y-auto rounded-lg border-[1.5px] px-3 py-2 text-sm">
          {people.map((p) => (
            <li key={p.student_id} className="py-0.5">
              {p.full_name}
              {p.student_code && <span className="text-muted-foreground"> · {p.student_code}</span>}
            </li>
          ))}
        </ul>
        <p className="text-sm">
          Tài khoản và lịch sử học được giữ nguyên, các em vẫn đăng nhập và tự luyện được, nhưng không còn bài giao của lớp.{' '}
          {isAdmin
            ? 'Các em chuyển sang "Chưa xếp lớp", xếp lại ở trang Người dùng.'
            : 'Bạn sẽ không còn xem được các em này. Chỉ admin xếp lại lớp được.'}
        </p>
        <ErrorNote error={remove.error} fallback="Không đưa được học viên ra khỏi lớp." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={remove.isPending}>
            Huỷ
          </Button>
          <Button type="button" variant="destructive" onClick={run} disabled={remove.isPending}>
            {remove.isPending ? 'Đang lưu…' : 'Đưa ra khỏi lớp'}
          </Button>
        </div>
      </div>
    </DialogFrame>
  )
}
