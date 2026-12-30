import { useState } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { PeriodFields } from './period-fields'
import { attemptsWithin, type DraftForm } from './report-draft-form'
import { formatVnDay } from './report-format'
import { COMMENT_FIELDS, COMMENT_MAX, type ReportData } from './report-types'

type Props = { form: DraftForm; data: ReportData; disabled: boolean; onChange: (form: DraftForm) => void }

export function ReportDraftFields({ form, data, disabled, onChange }: Props) {
  const [dropped, setDropped] = useState(false)
  const options = attemptsWithin(data.trend, form.from, form.to)
  // The list only covers the saved period, so a wider one needs a save first.
  const widened = (form.from !== '' && form.from < data.period.from) || (form.to !== '' && form.to > data.period.to)

  const changePeriod = (from: string, to: string) => {
    // Half-typed dates must not throw the choice away.
    const complete = from !== '' && to !== '' && to >= from
    const kept = !complete || attemptsWithin(data.trend, from, to).some((t) => t.attempt_id === form.finalAttemptId)
    if (form.finalAttemptId !== null) setDropped(!kept)
    onChange({ ...form, from, to, finalAttemptId: kept ? form.finalAttemptId : null })
  }

  return (
    <div className="space-y-5">
      <PeriodFields from={form.from} to={form.to} disabled={disabled} onChange={changePeriod} />

      <div className="space-y-1.5">
        <Label htmlFor="report-final">Bài đầu ra</Label>
        <select
          id="report-final"
          value={form.finalAttemptId ?? ''}
          disabled={disabled}
          aria-describedby="report-final-hint"
          onChange={(e) => {
            setDropped(false)
            onChange({ ...form, finalAttemptId: e.target.value || null })
          }}
          className="border-input bg-card h-9 w-full min-w-0 rounded-md border px-2 text-sm disabled:opacity-50"
        >
          <option value="">Chưa chọn</option>
          {[...options].reverse().map((t) => (
            <option key={t.attempt_id} value={t.attempt_id}>
              {formatVnDay(t.submitted_at)} · {t.total} điểm · {t.title}
            </option>
          ))}
        </select>
        <p id="report-final-hint" className="text-muted-foreground text-xs">
          {widened
            ? 'Bạn vừa nới rộng kỳ báo cáo. Bấm Lưu để thấy thêm các bài thi trong kỳ mới.'
            : 'Chọn trong các bài thi thử cả đề đã nộp trong kỳ. Để trống thì báo cáo ghi "Chưa có dữ liệu".'}
        </p>
        {dropped && (
          <p role="status" className="text-sm">
            Bài đầu ra đã chọn nằm ngoài kỳ mới nên được bỏ chọn. Hãy chọn lại.
          </p>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {COMMENT_FIELDS.map((f) => (
          <div key={f.key} className="space-y-1.5">
            <Label htmlFor={`report-${f.key}`}>{f.label}</Label>
            <Textarea
              id={`report-${f.key}`}
              rows={4}
              className="min-h-24"
              value={form.comments[f.key]}
              maxLength={COMMENT_MAX}
              readOnly={disabled}
              onChange={(e) => onChange({ ...form, comments: { ...form.comments, [f.key]: e.target.value } })}
            />
            <p className="text-muted-foreground text-right text-xs tabular-nums">
              {form.comments[f.key].length}/{COMMENT_MAX}
            </p>
          </div>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">Ô nhận xét để trống thì không in ra.</p>
    </div>
  )
}
