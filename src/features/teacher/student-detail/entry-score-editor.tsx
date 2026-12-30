import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import { entryScoreForm, parseEntryScore, shownTotal, type EntryScore } from './entry-score'
import { useSetEntryScore } from './use-entry-score'

type Props = { studentId: string; name: string; score: EntryScore }

const NO_SCORE: EntryScore = { total: null, listening: null, reading: null }

export function EntryScoreEditor(props: Props) {
  const [open, setOpen] = useState(false)
  const { total, listening, reading } = props.score
  const parts = listening !== null ? ` (Nghe ${listening}, Đọc ${reading})` : ''
  return (
    <>
      <span>{total === null ? 'Chưa có' : `${total}${parts}`}</span>
      <Button
        variant="ghost"
        size="sm"
        aria-label={total === null ? `Nhập điểm đầu vào cho ${props.name}` : `Sửa điểm đầu vào của ${props.name}`}
        onClick={() => setOpen(true)}
      >
        {total === null && 'Nhập'}
        <Pencil aria-hidden className="size-3.5 opacity-60" />
      </Button>
      {open && <EntryScoreDialog {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

function EntryScoreDialog({ studentId, name, score, onClose }: Props & { onClose: () => void }) {
  const [form, setForm] = useState(() => entryScoreForm(score))
  const [problem, setProblem] = useState<string | null>(null)
  const save = useSetEntryScore()
  const summed = form.listening !== '' && form.reading !== ''
  const change = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [field]: e.target.value })
    setProblem(null)
  }
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (save.isPending) return
    // A number input reports text like "3e" as empty, which would be saved as no score.
    if ([...e.currentTarget.querySelectorAll('input')].some((input) => input.validity.badInput)) {
      setProblem('Điểm chỉ gồm chữ số.')
      return
    }
    const parsed = parseEntryScore(form)
    if ('error' in parsed) setProblem(parsed.error)
    else save.mutate({ studentId, score: parsed.score }, { onSuccess: onClose })
  }

  // noValidate: the browser's own messages are not in Vietnamese and cannot explain the Listening + Reading rule.
  return (
    <DialogFrame open onOpenChange={(open) => !open && !save.isPending && onClose()} title={`Điểm đầu vào: ${name}`}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="entry-listening">Nghe</Label>
            <Input
              id="entry-listening"
              type="number"
              inputMode="numeric"
              min={5}
              max={495}
              step={5}
              value={form.listening}
              disabled={save.isPending}
              onChange={change('listening')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="entry-reading">Đọc</Label>
            <Input
              id="entry-reading"
              type="number"
              inputMode="numeric"
              min={5}
              max={495}
              step={5}
              value={form.reading}
              disabled={save.isPending}
              onChange={change('reading')}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="entry-total">Tổng điểm</Label>
          <Input
            id="entry-total"
            type="number"
            inputMode="numeric"
            min={10}
            max={990}
            step={5}
            value={shownTotal(form)}
            readOnly={summed}
            disabled={save.isPending}
            aria-describedby="entry-total-hint"
            onChange={change('total')}
          />
          <p id="entry-total-hint" className="text-muted-foreground text-xs">
            Có Nghe và Đọc thì tổng tự cộng. Chỉ biết tổng thì để trống hai ô trên. Học viên không thấy điểm này.
          </p>
        </div>
        {problem !== null && (
          <p role="alert" className="text-destructive text-sm">
            {problem}
          </p>
        )}
        <ErrorNote error={save.error} fallback="Lưu điểm đầu vào thất bại." />
        <div className="flex flex-wrap justify-end gap-2">
          {score.total !== null && (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto"
              disabled={save.isPending}
              onClick={() => save.mutate({ studentId, score: NO_SCORE }, { onSuccess: onClose })}
            >
              Xoá điểm
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
