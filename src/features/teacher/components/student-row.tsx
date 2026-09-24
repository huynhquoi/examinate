/**
 * Một hàng học sinh: xem, và sửa TẠI CHỖ.
 *
 * Là component riêng chứ không phải JSX trong `students.tsx` vì mỗi hàng cần state
 * đóng/mở riêng — giữ trong route thì phải quản một `Map<id, form>` cho cả bảng, và
 * đó là cách để một lần render lại làm mất thứ GV đang gõ ở hàng khác.
 *
 * ─── TÊN LÀ LINK (phase 05) ─────────────────────────────────────────────────
 *
 * Cột "Luyện tập" cũ (link riêng, luôn trỏ `/teacher/students/:id/practice`) đã bỏ
 * — trang đích giờ gộp cả Luyện tập lẫn Dictation (`student-detail.tsx`), nên bản
 * thân TÊN là link duy nhất tới đó. Chỉ áp dụng ở chế độ XEM: đang sửa thì ô tên là
 * `<Input>`, không có gì để link.
 *
 * ─── XOÁ PHẢI XÁC NHẬN ─────────────────────────────────────────────────────
 *
 * Xoá HS giờ cascade xoá luôn TOÀN BỘ lịch sử luyện tập của em ấy
 * (`practice_attempts.student_id … on delete cascade`, xem `use-students.ts`) —
 * không hoàn tác được, nên bấm Xoá không được thi hành ngay.
 */
import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TableCell, TableRow } from '@/components/ui/table'
import type { Student } from '../use-students'

export type StudentEdit = {
  fullName: string
  studentCode: string | null
  classLabel: string | null
}

type Props = {
  student: Student
  busy: boolean
  onSave: (edit: StudentEdit) => void
  onDelete: () => void
}

export function StudentRow({ student, busy, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    fullName: student.full_name,
    studentCode: student.student_code ?? '',
    classLabel: student.class_label ?? '',
  })

  const open = () => {
    // Nạp lại từ prop mỗi lần MỞ, không phải chỉ lúc mount: một lần lưu ở nơi khác
    // (hoặc bấm Huỷ rồi mở lại) thì ô nhập phải khớp thứ đang có trên server.
    setForm({
      fullName: student.full_name,
      studentCode: student.student_code ?? '',
      classLabel: student.class_label ?? '',
    })
    setEditing(true)
  }

  const save = () => {
    const fullName = form.fullName.trim()
    if (fullName === '') return
    onSave({
      fullName,
      studentCode: form.studentCode.trim() || null,
      classLabel: form.classLabel.trim() || null,
    })
    setEditing(false)
  }

  const confirmDelete = () => {
    if (window.confirm('Xoá học sinh sẽ xoá toàn bộ lịch sử luyện tập của em này. Xoá?')) {
      onDelete()
    }
  }

  if (!editing) {
    return (
      <TableRow>
        <TableCell>
          <Link
            to={`/teacher/students/${student.id}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            {student.full_name}
          </Link>
        </TableCell>
        <TableCell className="text-muted-foreground">{student.student_code ?? '—'}</TableCell>
        <TableCell className="text-muted-foreground">{student.class_label ?? '—'}</TableCell>
        <TableCell className="text-right">
          <div className="flex justify-end gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={open}>
              <Pencil />
              Sửa
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:bg-destructive/10"
              onClick={confirmDelete}
            >
              <Trash2 />
              Xoá
            </Button>
          </div>
        </TableCell>
      </TableRow>
    )
  }

  return (
    <TableRow className="bg-muted/30">
      <TableCell>
        <Input
          autoFocus
          value={form.fullName}
          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save()
            if (e.key === 'Escape') setEditing(false)
          }}
          aria-label="Họ tên"
          className="h-8"
        />
      </TableCell>
      <TableCell>
        <Input
          value={form.studentCode}
          onChange={(e) => setForm({ ...form, studentCode: e.target.value })}
          aria-label="Mã học sinh"
          className="h-8"
        />
      </TableCell>
      <TableCell>
        <Input
          value={form.classLabel}
          onChange={(e) => setForm({ ...form, classLabel: e.target.value })}
          aria-label="Lớp"
          className="h-8"
        />
      </TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-1.5">
          <Button
            type="button"
            size="sm"
            disabled={busy || form.fullName.trim() === ''}
            onClick={save}
          >
            Lưu
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
            Huỷ
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )
}
