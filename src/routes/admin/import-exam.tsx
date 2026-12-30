import { useRef, useState } from 'react'
import { ListChecks, Upload } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ImportConfirmPanel } from '@/features/teacher/import/components/import-confirm-panel'
import { ImportIssueList } from '@/features/teacher/import/components/import-issue-list'
import { ImportMediaPanel } from '@/features/teacher/import/components/import-media-panel'
import { ImportStepList, ImportStepNav } from '@/features/teacher/import/components/import-steps'
import { ImportSummaryTable } from '@/features/teacher/import/components/import-summary-table'
import { TapeCutterPanel } from '@/features/teacher/import/components/tape-cutter-panel'
import { excelIssues, furthestStep } from '@/features/teacher/import/import-progress'
import type { ImportReadResult } from '@/features/teacher/import/import-types'
import { useExamImport } from '@/features/teacher/import/use-exam-import'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { PageHeader } from '@/components/page-header'

const TEMPLATE_URL = '/exam-template.xlsx'

export function AdminImportExam() {
  const {
    title,
    setTitle,
    mediaNames,
    durations,
    read,
    busy,
    error,
    working,
    canImport,
    imported,
    groups,
    pickXlsx,
    pickMedia,
    addMedia,
    clearMedia,
    submit,
    leaveDialogProps,
  } = useExamImport()

  const [chosen, setChosen] = useState(0)
  const panels = useRef<HTMLDivElement>(null)
  const furthest = furthestStep(read, title)
  const current = Math.min(chosen, furthest)
  // Once the exam is in, going back to change the file would do nothing.
  const locked = working || imported !== null

  const go = (step: number) => {
    setChosen(step)
    panels.current?.focus()
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader title="Nhập đề mới" />

      <ImportStepList current={current} furthest={furthest} disabled={locked} onGo={go} />

      <div ref={panels} tabIndex={-1} className="space-y-4 outline-none">
        {error !== null && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
        )}

        {/* Inactive steps stay mounted: file inputs and the tape cutter keep what was chosen. */}
        <div hidden={current !== 0} className="space-y-4">
          <Card className="py-4">
            <CardContent className="space-y-3 px-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Upload className="size-5" />
                    1. File Excel
                  </h2>
                  <p className="text-muted-foreground mt-0.5 text-sm">
                    Tải lên để ĐỌC — file không được lưu ở đâu cả.
                  </p>
                </div>
                <a
                  href={TEMPLATE_URL}
                  download
                  className="border-border hover:bg-accent inline-flex items-center rounded-lg border px-3 py-1.5 text-sm font-medium pointer-coarse:min-h-11"
                >
                  Tải file mẫu
                </a>
              </div>

              <Input
                type="file"
                accept=".xlsx"
                aria-label="Chọn file Excel đề"
                disabled={working}
                onChange={(e) => pickXlsx(e.target.files?.[0] ?? null)}
              />

              <div className="space-y-1">
                <Label htmlFor="import-exam-title" className="text-sm font-medium">
                  Tên đề
                </Label>
                <Input
                  id="import-exam-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="ETS 2024 — Test 1"
                />
              </div>

              {busy.kind === 'reading' && <p className="text-muted-foreground text-sm">Đang đọc file…</p>}
            </CardContent>
          </Card>
          {read !== null && excelIssues(read).length > 0 && <ImportReport read={read} />}
        </div>

        <div hidden={current !== 1} className="space-y-4">
          <ImportMediaPanel
            chosen={mediaNames}
            referenced={read?.mediaFiles ?? []}
            missing={read?.missingMedia ?? []}
            durations={durations}
            measuring={busy.kind === 'measuring' ? { done: busy.done, total: busy.total } : null}
            onPick={(files) => void pickMedia(files)}
            onClear={clearMedia}
            disabled={working}
          />
          <TapeCutterPanel groups={groups} onAccept={(files) => void addMedia(files)} disabled={working} />
        </div>

        <div hidden={current !== 2} className="space-y-4">
          {read !== null && <ImportReport read={read} heading="3. Đối chiếu với hằng số TOEIC" />}
        </div>

        <div hidden={current !== 3}>
          <ImportConfirmPanel
            title={title.trim()}
            busy={busy}
            canImport={canImport}
            imported={imported}
            onSubmit={(hidden) => void submit(hidden)}
          />
        </div>

        <ImportStepNav current={current} furthest={furthest} disabled={locked} onGo={go} />
      </div>

      <LeaveAttemptConfirmDialog
        {...leaveDialogProps}
        description={
          busy.kind === 'uploading' || busy.kind === 'importing'
            ? 'Đề đang được nhập. Thoát thì việc nhập vẫn chạy tiếp, nhưng bạn sẽ không thấy báo lỗi nếu có. Xem lại trang Đề thi trước khi nhập lại.'
            : 'Đề chưa được nhập xong. Thoát là phải chọn lại file từ đầu.'
        }
      />
    </div>
  )
}

function ImportReport({ read, heading = 'Đối chiếu với hằng số TOEIC' }: { read: ImportReadResult; heading?: string }) {
  return (
    <>
      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ListChecks className="size-5" />
          {heading}
        </h2>
        <ImportSummaryTable summary={read.summary} />
      </section>
      <ImportIssueList issues={read.issues} issueCount={read.issueCount} issuesText={read.issuesText} />
    </>
  )
}
