import { AlertCircle } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { ValidationIssue } from '../import-types'

const SHEET_ORDER = ['(tổng thể)', 'Groups', 'Questions'] as const

export function ImportIssueList({
  issues,
  issueCount,
  issuesText,
  title,
  hideSheetNames = false,
}: {
  issues: ValidationIssue[]
  issueCount: number
  issuesText: string
  title?: string
  hideSheetNames?: boolean
}) {
  const [copied, setCopied] = useState(false)
  if (issues.length === 0) return null

  const copy = async () => {
    try {
      // Clipboard needs permission/HTTPS; failure is ignored because the list stays selectable.
      await navigator.clipboard.writeText(issuesText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="border-destructive/40 bg-destructive/5 space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-destructive flex items-center gap-2 text-sm font-semibold">
          <AlertCircle className="size-4" />
          {title ?? `${issueCount} lỗi — chưa nhập được`}
        </h2>
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          {copied ? 'Đã copy!' : 'Copy danh sách'}
        </Button>
      </div>

      {SHEET_ORDER.map((sheet) => {
        const rows = issues.filter((i) => i.sheet === sheet)
        if (rows.length === 0) return null
        return (
          <div key={sheet} className="space-y-1">
            {!hideSheetNames && (
              <p className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
                {sheet}
              </p>
            )}
            <ul className="space-y-1.5 text-sm">
              {rows.map((i, idx) => (
                <li key={idx} className="flex items-center gap-2">
                  <Badge variant="destructive" className="w-20 shrink-0 justify-center tabular-nums">
                    {i.row !== null ? `dòng ${i.row}` : '—'}
                  </Badge>
                  <span>{i.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      {issueCount > issues.length && (
        <p className="text-muted-foreground text-sm">
          … và {issueCount - issues.length} lỗi nữa. Sửa số này trước rồi đọc lại file.
        </p>
      )}
    </section>
  )
}
