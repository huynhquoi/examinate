import { useEffect, useRef, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel, useBreadcrumbParent } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  AssignmentActionDialog,
  AssignmentMenu,
  type AssignmentAction,
} from '@/features/teacher/assignments/assignment-actions'
import { AssignmentResultsTable } from '@/features/teacher/assignments/assignment-results-table'
import { assignmentScope, formatDateTime } from '@/features/teacher/assignments/assignment-status'
import { exportResults } from '@/features/teacher/assignments/export-results'
import {
  useAssignmentDetail,
  useAssignmentProgress,
  type AssignmentDetail,
  type AssignmentProgressRow,
} from '@/features/teacher/assignments/use-assignments'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { useManageBase } from '@/features/teacher/staff-role'

export function TeacherAssignmentDetail() {
  const { assignmentId = '' } = useParams<{ assignmentId: string }>()
  const detail = useAssignmentDetail(assignmentId)
  const progress = useAssignmentProgress(assignmentId)
  const { key } = useLocation()
  const loadedKey = useRef(key)
  const { refetch: refetchDetail } = detail
  const { refetch: refetchProgress } = progress

  // A notification can link to the page already open: the URL stays the same, only the key changes.
  useEffect(() => {
    if (loadedKey.current === key) return
    loadedKey.current = key
    void refetchDetail()
    void refetchProgress()
  }, [key, refetchDetail, refetchProgress])

  if (detail.data) return <Results detail={detail.data} rows={progress.data} error={detail.error ?? progress.error} />
  if (detail.error) return <ErrorNote error={detail.error} fallback="Không tải được bài giao." />
  return <p className="text-muted-foreground text-sm">Đang tải…</p>
}

type Props = { detail: AssignmentDetail; rows: AssignmentProgressRow[] | undefined; error: unknown }

function Results({ detail, rows, error }: Props) {
  const navigate = useNavigate()
  const classUrl = `${useManageBase()}/classes/${detail.class_id}`
  const [action, setAction] = useState<AssignmentAction | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportFailed, setExportFailed] = useState(false)
  useBreadcrumbParent(detail.class_name, classUrl)
  useBreadcrumbLabel(detail.target_name)

  const runExport = async () => {
    if (rows === undefined) return
    setExporting(true)
    setExportFailed(false)
    try {
      await exportResults(detail, rows)
    } catch {
      setExportFailed(true)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title={detail.target_name}
        meta={
          <span className="flex flex-wrap items-center gap-2">
            {detail.class_name} · {assignmentScope(detail)} · hạn {formatDateTime(detail.due_at)}
            {detail.target_hidden && <Badge variant="muted">Đang ẩn, học viên không thấy</Badge>}
          </span>
        }
        actions={
          <>
            <Button variant="outline" disabled={exporting || !rows?.length} onClick={() => void runExport()}>
              {exporting ? <Loader2 className="animate-spin" /> : <Download />}
              Xuất Excel
            </Button>
            <AssignmentMenu name={detail.target_name} onAction={setAction} />
          </>
        }
      />
      {exportFailed && <ErrorNote error={new Error('Không xuất được file. Kiểm tra mạng rồi thử lại.')} fallback="" />}
      <ErrorNote error={error} fallback="Không tải được kết quả bài giao." />
      {rows === undefined && !error && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {rows && <AssignmentResultsTable detail={detail} rows={rows} />}
      {action && (
        <AssignmentActionDialog
          action={action}
          row={detail}
          onClose={() => setAction(null)}
          onDeleted={() => navigate(`${classUrl}?tab=assignments`, { replace: true })}
        />
      )}
    </div>
  )
}
