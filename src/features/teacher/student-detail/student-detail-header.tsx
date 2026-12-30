import { useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { AssignmentFormDialog } from '../assignments/assignment-form-dialog'
import { formatDateTime } from '../assignments/assignment-status'
import { StudentGoalEditor } from '../classes/student-goal-editor'
import { useManageBase } from '../staff-role'
import { useClasses } from '../use-classes'
import { EntryScoreEditor } from './entry-score-editor'
import type { StudentProfile } from './use-student-detail'

export function StudentDetailHeader({ profile }: { profile: StudentProfile | null | undefined }) {
  const base = useManageBase()
  const [assigning, setAssigning] = useState(false)
  const classes = useClasses().data

  if (!profile) return <PageHeader title="Học viên" />

  const ended = classes?.find((c) => c.id === profile.class_id)?.endedAt != null
  const blocked =
    profile.class_id === null
      ? 'Xếp lớp cho em trước rồi mới giao bài được.'
      : ended
        ? 'Lớp của em đã kết thúc, mở lại lớp mới giao bài được.'
        : null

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
            <div className="flex items-center gap-1">
              Mục tiêu:
              <StudentGoalEditor studentId={profile.id} name={profile.full_name} target={profile.target_total} />
            </div>
            <div className="flex flex-wrap items-center gap-1 tabular-nums">
              Điểm đầu vào:
              <EntryScoreEditor
                key={profile.id}
                studentId={profile.id}
                name={profile.full_name}
                score={{ total: profile.entry_total, listening: profile.entry_listening, reading: profile.entry_reading }}
              />
            </div>
          </>
        }
        actions={
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <Button
              variant="outline"
              disabled={blocked !== null}
              aria-describedby={blocked !== null ? 'assign-blocked' : undefined}
              onClick={() => setAssigning(true)}
            >
              <ClipboardList aria-hidden />
              Giao bài cho lớp
            </Button>
            {blocked !== null && (
              <p id="assign-blocked" className="text-muted-foreground text-xs">
                {blocked}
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
