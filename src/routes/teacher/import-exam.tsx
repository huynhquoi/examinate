/**
 * Nhập đề từ Excel qua web. Không cần terminal.
 *
 * ─── FILE EXCEL KHÔNG ĐƯỢC LƯU ─────────────────────────────────────────────
 *
 * Tải lên để ĐỌC, hiện lên UI, rồi biến mất cùng request. Chỉ file MEDIA lên bucket, vì
 * đề cần chúng lúc thi.
 *
 * ─── VÌ SAO ĐÂY LÀ TRANG "ĐỌC VÀ ĐỐI CHIẾU", KHÔNG PHẢI TRANG SOẠN 200 CÂU ──
 *
 * Excel LÀ công cụ soạn đề (CLAUDE.md §5): gõ 200 câu trong form web chậm hơn gõ trong
 * Excel, và không có copy-paste theo cột. Việc của trang này là ba thứ Excel không làm
 * được: đối chiếu với hằng số TOEIC, báo lỗi kèm số dòng, và đưa media lên bucket.
 *
 * Sửa nội dung thì sửa trong Excel rồi đọc lại — mỗi lần đọc lại chỉ mất một request.
 *
 * Điều phối ba bước nằm ở `use-exam-import.ts`; file này chỉ là JSX.
 */
import { Link } from 'react-router-dom'
import { ImportIssueList } from '@/features/teacher/import/components/import-issue-list'
import { ImportMediaPanel } from '@/features/teacher/import/components/import-media-panel'
import { ImportSummaryTable } from '@/features/teacher/import/components/import-summary-table'
import { TapeCutterPanel } from '@/features/teacher/import/components/tape-cutter-panel'
import { useExamImport } from '@/features/teacher/import/use-exam-import'

const TEMPLATE_URL = '/exam-template.xlsx'

export function TeacherImportExam() {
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
    groups,
    pickXlsx,
    pickMedia,
    addMedia,
    clearMedia,
    submit,
  } = useExamImport()

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div>
        <Link to="/teacher/exams" className="text-muted-foreground text-xs hover:underline">
          ← Đề thi
        </Link>
        <h1 className="text-lg font-semibold">Nhập đề mới</h1>
      </div>

      {/* ── 1. File Excel ── */}
      <section className="border-border bg-card space-y-3 rounded-xl border p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">1. File Excel</h2>
            <p className="text-muted-foreground mt-0.5 text-xs">
              Tải lên để ĐỌC — file không được lưu ở đâu cả.
            </p>
          </div>
          <a
            href={TEMPLATE_URL}
            download
            className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-xs font-medium"
          >
            Tải file mẫu
          </a>
        </div>

        <input
          type="file"
          accept=".xlsx"
          disabled={working}
          onChange={(e) => pickXlsx(e.target.files?.[0] ?? null)}
          className="border-border w-full rounded-lg border p-2 text-sm disabled:opacity-50"
        />

        <label className="block space-y-1">
          <span className="text-xs font-medium">Tên đề</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ETS 2024 — Test 1"
            className="border-border focus-visible:ring-ring w-full rounded-lg border bg-transparent px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
          />
        </label>

        {busy.kind === 'reading' && <p className="text-muted-foreground text-xs">Đang đọc file…</p>}
      </section>

      {/* ── 2. Media ── */}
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

      {error !== null && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
      )}

      {/* ── 3. Đối chiếu ── */}
      {read !== null && (
        <>
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">3. Đối chiếu với hằng số TOEIC</h2>
            <ImportSummaryTable summary={read.summary} />
          </section>

          <ImportIssueList
            issues={read.issues}
            issueCount={read.issueCount}
            issuesText={read.issuesText}
          />

          <section className="border-border bg-card flex flex-wrap items-center gap-3 rounded-xl border p-4">
            <button
              type="button"
              disabled={!canImport}
              onClick={() => void submit()}
              className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              {busy.kind === 'uploading'
                ? `Đang tải media ${busy.done}/${busy.total}…`
                : busy.kind === 'importing'
                  ? 'Đang ghi đề…'
                  : 'Nhập đề'}
            </button>

            <p className="text-muted-foreground text-xs">
              {read.ok
                ? 'Đề mới vào trạng thái CHƯA mở — sinh link ở trang Đề thi khi cần.'
                : 'Sửa hết lỗi ở trên rồi chọn lại file.'}
            </p>
          </section>
        </>
      )}
    </div>
  )
}
