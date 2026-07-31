/**
 * Danh sách lỗi validate, nhóm theo sheet, KÈM SỐ DÒNG EXCEL.
 *
 * Số dòng là điểm chính: "Questions dòng 47" thì GV mở Excel bấm Ctrl+G là tới; "record
 * thứ 46" thì không, và id nội bộ thì vô nghĩa với người đang mở file.
 *
 * Có nút copy cả khối: 80 lỗi thì đọc trên web để sửa trong Excel là bất tiện.
 */
import { useState } from 'react'
import type { ValidationIssue } from '../import-types'

const SHEET_ORDER = ['(tổng thể)', 'Groups', 'Questions'] as const

export function ImportIssueList({
  issues,
  issueCount,
  issuesText,
}: {
  issues: ValidationIssue[]
  issueCount: number
  issuesText: string
}) {
  const [copied, setCopied] = useState(false)
  if (issues.length === 0) return null

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(issuesText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard cần quyền/HTTPS. Danh sách bên dưới vẫn chọn tay được.
      setCopied(false)
    }
  }

  return (
    <section className="border-destructive/40 bg-destructive/5 space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-destructive text-sm font-semibold">
          {issueCount} lỗi — chưa nhập được
        </h2>
        <button
          type="button"
          onClick={() => void copy()}
          className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-xs font-medium"
        >
          {copied ? 'Đã copy!' : 'Copy danh sách'}
        </button>
      </div>

      {SHEET_ORDER.map((sheet) => {
        const rows = issues.filter((i) => i.sheet === sheet)
        if (rows.length === 0) return null
        return (
          <div key={sheet} className="space-y-1">
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              {sheet}
            </p>
            <ul className="space-y-1 text-sm">
              {rows.map((i, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="text-muted-foreground w-20 shrink-0 tabular-nums">
                    {i.row !== null ? `dòng ${i.row}` : '—'}
                  </span>
                  <span>{i.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      {issueCount > issues.length && (
        <p className="text-muted-foreground text-xs">
          … và {issueCount - issues.length} lỗi nữa. Sửa số này trước rồi đọc lại file.
        </p>
      )}
    </section>
  )
}
