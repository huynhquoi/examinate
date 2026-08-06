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
import { Link } from 'react-router-dom'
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

const INPUT =
  'border-border focus-visible:ring-ring w-full rounded border bg-transparent px-2 py-1 text-sm focus-visible:ring-2 focus-visible:outline-none'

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
      <tr className="border-border border-t">
        <td className="p-2">{student.full_name}</td>
        <td className="text-muted-foreground p-2">{student.student_code ?? '—'}</td>
        <td className="text-muted-foreground p-2">{student.class_label ?? '—'}</td>
        <td className="p-2">
          <Link
            to={`/teacher/students/${student.id}/practice`}
            className="text-primary text-xs font-medium hover:underline"
          >
            Luyện tập
          </Link>
        </td>
        <td className="space-x-1 p-2 text-right whitespace-nowrap">
          <button
            type="button"
            onClick={open}
            className="border-border hover:bg-accent rounded border px-2 py-1 text-xs font-medium"
          >
            Sửa
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="text-destructive hover:bg-destructive/10 rounded px-2 py-1 text-xs font-medium"
          >
            Xoá
          </button>
        </td>
      </tr>
    )
  }

  return (
    <tr className="border-border bg-muted/30 border-t">
      <td className="p-2">
        <input
          autoFocus
          value={form.fullName}
          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save()
            if (e.key === 'Escape') setEditing(false)
          }}
          aria-label="Họ tên"
          className={INPUT}
        />
      </td>
      <td className="p-2">
        <input
          value={form.studentCode}
          onChange={(e) => setForm({ ...form, studentCode: e.target.value })}
          aria-label="Mã học sinh"
          className={INPUT}
        />
      </td>
      <td className="p-2">
        <input
          value={form.classLabel}
          onChange={(e) => setForm({ ...form, classLabel: e.target.value })}
          aria-label="Lớp"
          className={INPUT}
        />
      </td>
      <td className="p-2">
        <Link
          to={`/teacher/students/${student.id}/practice`}
          className="text-primary text-xs font-medium hover:underline"
        >
          Luyện tập
        </Link>
      </td>
      <td className="space-x-1 p-2 text-right whitespace-nowrap">
        <button
          type="button"
          disabled={busy || form.fullName.trim() === ''}
          onClick={save}
          className="bg-primary text-primary-foreground hover:bg-primary/90 rounded px-2 py-1 text-xs font-semibold disabled:opacity-50"
        >
          Lưu
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="border-border hover:bg-accent rounded border px-2 py-1 text-xs font-medium"
        >
          Huỷ
        </button>
      </td>
    </tr>
  )
}
