import { useState } from 'react'
import { KeyRound, Pencil, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { confirmDeleteStudent } from '../components/confirm-delete-student'
import { StudentAccountDialog } from '../components/student-account-dialog'
import { StudentEditDialog } from '../components/student-edit-dialog'
import { STATUS_BADGES, STATUS_LABELS } from '../people/people-status'
import { useIsAdmin } from '../staff-role'
import { useDeleteStudent } from '../use-students'
import { StudentNotes } from './student-notes'
import type { StudentProfile } from './use-student-detail'

export function ProfileTab({ profile }: { profile: StudentProfile }) {
  const navigate = useNavigate()
  const isAdmin = useIsAdmin()
  const [dialog, setDialog] = useState<'account' | 'edit' | null>(null)
  const remove = useDeleteStudent()
  const close = () => setDialog(null)

  const onDelete = async () => {
    if (!(await confirmDeleteStudent(profile, remove.mutateAsync))) return
    navigate(isAdmin ? '/admin/users?role=student' : `/classes/${profile.class_id}`, { replace: true })
  }

  const fields = [
    { label: 'Họ tên', value: profile.full_name },
    { label: 'Mã học viên', value: profile.student_code ?? '—' },
    { label: 'Email đăng nhập', value: profile.email ?? '—' },
    { label: 'Lớp', value: profile.class_name ?? 'Chưa xếp lớp' },
    { label: 'Giáo viên', value: profile.teacher_name ?? '—' },
    {
      label: 'Tài khoản',
      value: <Badge variant={STATUS_BADGES[profile.account_status]}>{STATUS_LABELS[profile.account_status]}</Badge>,
    },
  ]

  return (
    <div className="space-y-4">
      <section aria-label="Hồ sơ" className="border-border bg-card space-y-5 rounded-xl border-[1.5px] p-5">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
          {fields.map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="text-muted-foreground text-xs">{label}</dt>
              <dd className="mt-0.5 text-sm font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={remove.isPending} onClick={() => setDialog('account')}>
            <KeyRound aria-hidden />
            {profile.email === null ? 'Cấp tài khoản' : 'Tài khoản'}
          </Button>
          <Button variant="outline" disabled={remove.isPending} onClick={() => setDialog('edit')}>
            <Pencil aria-hidden />
            Sửa, chuyển lớp
          </Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => void onDelete()}>
            <Trash2 aria-hidden />
            {remove.isPending ? 'Đang xoá…' : 'Xoá học viên'}
          </Button>
        </div>
        {dialog === 'account' && <StudentAccountDialog student={profile} onClose={close} />}
        {dialog === 'edit' && <StudentEditDialog student={profile} onClose={close} />}
      </section>
      <StudentNotes studentId={profile.id} />
    </div>
  )
}
