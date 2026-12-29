import { useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { AssignmentFormDialog } from '../assignments/assignment-form-dialog'
import { formatDateTime } from '../assignments/assignment-status'
import { useManageBase } from '../staff-role'
import type { StudentProfile } from './use-student-detail'

export function StudentDetailHeader({ profile }: { profile: StudentProfile | null | undefined }) {
  const base = useManageBase()
  const [assigning, setAssigning] = useState(false)

  if (!profile) return <PageHeader title="Học viên" />

  return (
    <>
      <PageHeader
        title={profile.full_name}
        meta={
          <>
            <p>
              {profile.student_code ?? 'Chưa có mã'} ·{' '}
              {profile.class_id ? (
                <Link to={`${base}/classes/${profile.class_id}`} className="hover:underline">
                  {profile.class_name}
                </Link>
              ) : (
                'Chưa xếp lớp'
              )}
              {profile.teacher_name && ` · Giáo viên ${profile.teacher_name}`}
            </p>
            <p>
              {profile.last_activity_at
                ? `Hoạt động cuối ${formatDateTime(profile.last_activity_at)}`
                : 'Chưa có hoạt động nào'}
            </p>
          </>
        }
        actions={
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <Button
              variant="outline"
              disabled={profile.class_id === null}
              aria-describedby={profile.class_id === null ? 'assign-blocked' : undefined}
              onClick={() => setAssigning(true)}
            >
              <ClipboardList aria-hidden />
              Giao bài cho lớp
            </Button>
            {profile.class_id === null && (
              <p id="assign-blocked" className="text-muted-foreground text-xs">
                Xếp lớp cho em trước rồi mới giao bài được.
              </p>
            )}
          </div>
        }
      />
      {assigning && profile.class_id && (
        <AssignmentFormDialog classId={profile.class_id} onClose={() => setAssigning(false)} />
      )}
    </>
  )
}
