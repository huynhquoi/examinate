/**
 * Một hàng học sinh: xem, và sửa TẠI CHỖ.
 *
 * Là component riêng chứ không phải JSX trong `students.tsx` vì mỗi hàng cần state
 * đóng/mở riêng — giữ trong route thì phải quản một `Map<id, form>` cho cả bảng, và
 * đó là cách để một lần render lại làm mất thứ GV đang gõ ở hàng khác.
 *
 * ─── VÌ SAO SỬA TẠI CHỖ MỚI ĐỦ ─────────────────────────────────────────────
 *
 * Từ khi có link lớp, học sinh vào bài bằng cách nhập họ tên khớp CHÍNH XÁC hàng này.
 * Một cái tên gõ lệch dấu là em ấy đứng ngoài giữa buổi thi. Đường cũ (xoá rồi thêm
 * lại) không đi được với em đã có lượt thi: FK `on delete restrict` chặn.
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

  if (!editing) {
    return (
      <TableRow>
        <TableCell>{student.full_name}</TableCell>
        <TableCell className="text-muted-foreground">{student.student_code ?? '—'}</TableCell>
        <TableCell className="text-muted-foreground">{student.class_label ?? '—'}</TableCell>
        <TableCell>
          <Link
            to={`/teacher/students/${student.id}/practice`}
            className="text-xs font-medium text-primary hover:underline"
          >
            Luyện tập
          </Link>
        </TableCell>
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
              onClick={onDelete}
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
      <TableCell>
        <Link
          to={`/teacher/students/${student.id}/practice`}
          className="text-xs font-medium text-primary hover:underline"
        >
          Luyện tập
        </Link>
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
