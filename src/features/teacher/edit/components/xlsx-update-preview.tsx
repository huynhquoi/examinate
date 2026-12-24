import type { XlsxPreviewOk } from '../xlsx-update-types'

function Excerpt({ before, after }: { before: string; after: string }) {
  return (
    <div className="grid gap-1 sm:grid-cols-2">
      <p className="bg-destructive/5 rounded p-1.5 whitespace-pre-line">{before || '(trống)'}</p>
      <p className="rounded bg-emerald-500/10 p-1.5 whitespace-pre-line">{after || '(trống)'}</p>
    </div>
  )
}

export function XlsxUpdatePreview({ preview }: { preview: XlsxPreviewOk }) {
  const { counts, guard, contentChanges, explanationExamples } = preview
  const rows: [string, number, number][] = [
    ['Giải thích', counts.explanation.changed, counts.explanation.cleared],
    ['Câu hỏi', counts.questionText, 0],
    ['Đáp án A–D', counts.options, 0],
    ['Đáp án đúng', counts.correctAnswer, 0],
    ['Passage', counts.passages, 0],
    ['Transcript', counts.transcript.changed, counts.transcript.cleared],
  ]
  const pct = Math.round(guard.ratio * 1000) / 10

  return (
    <div className="space-y-3 text-sm">
      <table className="w-full max-w-sm tabular-nums">
        <thead>
          <tr className="text-muted-foreground text-left">
            <th className="font-medium">Nội dung</th>
            <th className="font-medium">Đổi</th>
            <th className="font-medium">Xoá trắng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, changed, cleared]) => (
            <tr key={label}>
              <td>{label}</td>
              <td>{changed}</td>
              <td>{cleared}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-muted-foreground">
        Nội dung tiếng Anh khác: {guard.changedCells}/{guard.comparedCells} ô ({pct}%)
      </p>

      {explanationExamples.length > 0 && (
        <div className="space-y-2">
          <p className="font-medium">Ví dụ giải thích (trước → sau)</p>
          {explanationExamples.map((e) => (
            <div key={e.questionNo} className="space-y-1">
              <p className="text-muted-foreground">Câu {e.questionNo}</p>
              <Excerpt before={e.before} after={e.after} />
            </div>
          ))}
        </div>
      )}

      {contentChanges.length > 0 && (
        <div className="space-y-2">
          <p className="font-medium">Thay đổi nội dung khác</p>
          {contentChanges.map((c, i) => (
            <div key={i} className="space-y-1">
              <p className="text-muted-foreground">
                {c.label} · {c.field}
              </p>
              <Excerpt before={c.before} after={c.after} />
            </div>
          ))}
          {preview.moreContentChanges > 0 && (
            <p className="text-muted-foreground">… và {preview.moreContentChanges} thay đổi nữa</p>
          )}
        </div>
      )}
    </div>
  )
}
