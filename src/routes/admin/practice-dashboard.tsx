import { PageHeader } from '@/components/page-header'
import { PracticeStatsPanel } from '@/features/teacher/stats/practice-stats-panel'

export function AdminPracticeDashboard() {
  return (
    <div className="w-full space-y-4">
      <PageHeader title="Luyện tập" />
      <PracticeStatsPanel showClassFilter />
    </div>
  )
}
