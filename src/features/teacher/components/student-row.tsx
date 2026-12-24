import { useState } from 'react'
import { KeyRound, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TableCell, TableRow } from '@/components/ui/table'
import type { Student } from '../use-students'
import { StudentAccountDialog } from './student-account-dialog'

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
  const [accountOpen, setAccountOpen] = useState(false)
  const [form, setForm] = useState({
    fullName: student.full_name,
    studentCode: student.student_code ?? '',
    classLabel: student.class_label ?? '',
  })

  const open = () => {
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
            className="-my-1.5 inline-block py-1.5 text-sm font-medium text-primary hover:underline"
          >
            {student.full_name}
          </Link>
        </TableCell>
        <TableCell className="text-muted-foreground">{student.student_code ?? '—'}</TableCell>
        <TableCell className="text-muted-foreground">{student.class_label ?? '—'}</TableCell>
        <TableCell className="text-muted-foreground">{student.email ?? '—'}</TableCell>
        <TableCell className="text-right">
          <div className="flex justify-end gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={() => setAccountOpen(true)}>
              <KeyRound />
              {student.email === null ? 'Cấp tài khoản' : 'Tài khoản'}
            </Button>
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
          {accountOpen && <StudentAccountDialog student={student} onClose={() => setAccountOpen(false)} />}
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
      <TableCell className="text-muted-foreground">{student.email ?? '—'}</TableCell>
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
