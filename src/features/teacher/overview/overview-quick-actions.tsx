import { useState } from 'react'
import { BookPlus, FilePlus2, School, UserPlus, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ClassNameDialog } from '../components/class-name-dialog'
import { TeacherCreateDialog } from '../components/teacher-create-dialog'
import { OverviewCard } from './overview-card'

export function OverviewQuickActions() {
  const [dialog, setDialog] = useState<'class' | 'teacher' | null>(null)
  const close = () => setDialog(null)
  return (
    <OverviewCard id="overview-actions" title="Thao tác nhanh" icon={Zap}>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Button asChild variant="outline" className="h-11">
          <Link to="/admin/exams/new">
            <FilePlus2 aria-hidden />
            Nhập đề thi
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link to="/admin/vocab-books">
            <BookPlus aria-hidden />
            Nhập từ vựng
          </Link>
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={() => setDialog('class')}>
          <School aria-hidden />
          Tạo lớp học
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={() => setDialog('teacher')}>
          <UserPlus aria-hidden />
          Tạo giáo viên
        </Button>
      </div>
      {dialog === 'class' && <ClassNameDialog target={null} onClose={close} />}
      {dialog === 'teacher' && <TeacherCreateDialog onClose={close} />}
    </OverviewCard>
  )
}
