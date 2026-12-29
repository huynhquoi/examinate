import { PageHeader } from '@/components/page-header'
import { AssignmentsPanel } from '@/features/teacher/assignments/assignments-panel'

export function AdminAssignments() {
  return (
    <div className="w-full space-y-4">
      <PageHeader title="Bài giao" />
      <AssignmentsPanel />
    </div>
  )
}
