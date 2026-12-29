import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ErrorNote } from '../../components/error-note'
import { EdgeFunctionError } from '../../unwrap-function-response'
import { useUpdateBookWord } from '../use-vocab-books'
import type { BookWord, EditableWordField } from '../vocab-books-api'

type FieldSpec = { key: EditableWordField; label: string; long?: true; numeric?: true }

const FIELDS: readonly FieldSpec[] = [
  { key: 'meaning', label: 'Nghĩa', long: true },
  { key: 'pos', label: 'Loại từ' },
  { key: 'level', label: 'Cấp độ (A1 đến C2)' },
  { key: 'ipa_us', label: 'Phiên âm US' },
  { key: 'ipa_uk', label: 'Phiên âm UK' },
  { key: 'example', label: 'Câu ví dụ', long: true },
  { key: 'example_vi', label: 'Dịch ví dụ', long: true },
  { key: 'collocations', label: 'Cụm từ', long: true },
  { key: 'synonyms', label: 'Đồng nghĩa', long: true },
  { key: 'antonyms', label: 'Trái nghĩa', long: true },
  { key: 'family', label: 'Họ từ', long: true },
  { key: 'tip', label: 'Mẹo TOEIC', long: true },
  { key: 'part', label: 'Part', numeric: true },
  { key: 'question_no', label: 'Câu', numeric: true },
  { key: 'tests_count', label: 'Số đề gặp', numeric: true },
  { key: 'tests', label: 'Đề' },
]

const textOf = (word: BookWord, key: EditableWordField) => String(word[key] ?? '')

export function BookWordEditDialog({ word, onClose }: { word: BookWord; onClose: () => void }) {
  const [draft, setDraft] = useState<Partial<Record<EditableWordField, string>>>({})
  const save = useUpdateBookWord()
  const problems = save.error instanceof EdgeFunctionError ? save.error.fields : {}
  const hasProblems = Object.keys(problems).length > 0

  // Only touched fields are sent, so a stale dialog cannot undo a newer edit of another field.
  const changes = Object.fromEntries(
    Object.entries(draft).filter(([key, text]) => text.trim() !== textOf(word, key as EditableWordField).trim()),
  )
  const canSave = Object.keys(changes).length > 0 && draft.meaning?.trim() !== '' && !save.isPending

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (canSave) save.mutate({ wordId: word.id, fields: changes }, { onSuccess: onClose })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !save.isPending && onClose()} title="Sửa từ">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1">
          <p className="text-lg font-semibold break-words">{word.word}</p>
          <p className="text-muted-foreground text-xs">
            Không đổi được từ gốc ở đây vì thẻ của học viên nối với sổ bằng chính chữ này. Muốn đổi thì sửa file Excel rồi nhập lại.
          </p>
        </div>
        {FIELDS.map(({ key, label, long, numeric }) => {
          const Control = long ? Textarea : Input
          const problem = problems[key]
          return (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`word-${key}`}>{label}</Label>
              <Control
                id={`word-${key}`}
                value={draft[key] ?? textOf(word, key)}
                required={key === 'meaning'}
                inputMode={numeric ? 'numeric' : undefined}
                aria-invalid={problem !== undefined}
                aria-describedby={problem === undefined ? undefined : `word-${key}-error`}
                onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  setDraft((d) => ({ ...d, [key]: e.target.value }))
                }
              />
              {problem !== undefined && (
                <p id={`word-${key}-error`} role="alert" className="text-destructive text-xs break-words">
                  {problem}
                </p>
              )}
            </div>
          )
        })}
        <p className="text-muted-foreground text-xs">
          Học viên mở sổ sẽ thấy bản mới. Thẻ các em đã học giữ nguyên nội dung cũ. Nhập lại Excel sẽ ghi đè bản sửa này.
        </p>
        {!hasProblems && <ErrorNote error={save.error} fallback="Lưu thất bại." />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={!canSave}>
            {save.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
