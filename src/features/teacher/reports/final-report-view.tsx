import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import { PRINT_HINT, PrintButton } from './print-button'
import { ReportSheet } from './report-sheet'
import type { Report, ReportData } from './report-types'
import { useCreateReport } from './use-reports'

type Props = { report: Report; data: ReportData; currentClassId: string | null; base: string; onPrint: () => void }

export function FinalReportView({ report, data, currentClassId, base, onPrint }: Props) {
  const create = useCreateReport()
  const navigate = useNavigate()
  const sameClass = currentClassId === data.class.id

  const onCopy = () =>
    create.mutate(
      { studentId: report.student_id, from: null, to: null, copyFrom: report.id },
      { onSuccess: (r) => navigate(`${base}/${r.id}`, { state: { existingDraft: !r.created } }) },
    )

  return (
    <>
      <div className="space-y-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <PrintButton onPrint={onPrint} />
          {sameClass && (
            <Button type="button" variant="outline" onClick={onCopy} disabled={create.isPending}>
              {create.isPending ? 'Đang tạo…' : 'Tạo bản mới từ bản này'}
            </Button>
          )}
        </div>
        <ErrorNote error={create.error} fallback="Không tạo được bản mới." />
        <p className="text-muted-foreground text-xs">
          Báo cáo đã chốt, không sửa được nữa. {!sameClass && 'Báo cáo này thuộc lớp cũ nên không tạo bản mới từ đây được. '}
          {PRINT_HINT}
        </p>
      </div>
      <ReportSheet report={report} data={data} />
    </>
  )
}
