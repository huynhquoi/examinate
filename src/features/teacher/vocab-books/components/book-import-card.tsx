import { useState } from 'react'
import { X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { collapseSpaces } from '@/lib/vocab/vocab-text'
import { ImportIssueList } from '../../import/components/import-issue-list'
import type { ImportItem } from '../book-import-queue'
import { BookPreviewSummary } from './book-preview-summary'

type Props = {
  item: ImportItem
  duplicate: boolean
  locked: boolean
  onRecheck: (name: string) => void
  onConfirmRemoval: (value: boolean) => void
  onRemove: () => void
}

function StatusBadge({ item }: { item: ImportItem }) {
  const { state } = item
  switch (state.status) {
    case 'checking':
      return <Badge variant="muted">Đang kiểm tra…</Badge>
    case 'importing':
      return <Badge variant="muted">Đang nhập…</Badge>
    case 'done':
      return <Badge variant="success">Đã nhập</Badge>
    case 'ready':
      return <Badge variant="default">{state.preview.bookId === null ? 'Sổ mới' : 'Cập nhật sổ có sẵn'}</Badge>
    default:
      return <Badge variant="destructive">Chưa nhập được</Badge>
  }
}

export function BookImportCard({ item, duplicate, locked, onRecheck, onConfirmRemoval, onRemove }: Props) {
  const [draft, setDraft] = useState(item.name)
  const { state } = item
  const done = state.status === 'done'

  const commitName = () => {
    const name = collapseSpaces(draft)
    setDraft(name)
    if (name !== item.name) onRecheck(name)
  }

  return (
    <li className="border-border space-y-3 rounded-lg border p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span role="status">
              <StatusBadge item={item} />
            </span>
            <span className="text-muted-foreground min-w-0 truncate text-xs">{item.file.name}</span>
          </div>
          {done ? (
            <p className="font-medium break-words">{item.name}</p>
          ) : (
            <Input
              aria-label={`Tên sổ cho file ${item.file.name}`}
              aria-invalid={duplicate}
              className="max-w-md"
              maxLength={80}
              disabled={locked}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Bỏ file ${item.file.name}`}
          disabled={locked}
          onClick={onRemove}
        >
          <X />
        </Button>
      </div>

      {duplicate && (
        <p role="alert" className="text-destructive text-sm">
          Có file khác trong danh sách cũng tên này. Đổi tên hoặc bỏ bớt một file.
        </p>
      )}
      {(state.status === 'ready' || state.status === 'importing') && (
        <BookPreviewSummary
          preview={state.preview}
          confirmed={item.removalConfirmed}
          locked={locked}
          onConfirm={onConfirmRemoval}
        />
      )}
      {state.status === 'invalid' && (
        <ImportIssueList
          issues={state.issues.issues.map((i) => ({ ...i, sheet: '(tổng thể)' }))}
          issueCount={state.issues.issueCount}
          issuesText={state.issues.issuesText}
          hideSheetNames
        />
      )}
      {state.status === 'failed' && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-destructive text-sm">{state.message}</p>
          <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => onRecheck(item.name)}>
            Kiểm tra lại
          </Button>
        </div>
      )}
      {done && (
        <p className="text-sm">
          {state.result.created
            ? `Đã tạo sổ mới với ${state.result.wordCount} từ.`
            : `Sổ có ${state.result.wordCount} từ: thêm ${state.result.added}, sửa ${state.result.changed}, xoá ${state.result.removed}.`}
        </p>
      )}
    </li>
  )
}
