import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ABSENCE_NOTE_MAX, ABSENCE_REASONS } from './absence-reasons'
import { fieldId, type DraftRow, type RosterStudent, type RowError } from './attendance-draft'

type Props = {
  student: RosterStudent
  row: DraftRow
  error: RowError | null
  disabled: boolean
  onChange: (row: DraftRow) => void
}

const CHOICES = [
  { status: 'present', label: 'Có mặt', icon: Check, checked: 'peer-checked:border-success-soft-foreground peer-checked:bg-success-soft peer-checked:text-success-soft-foreground' },
  { status: 'absent', label: 'Nghỉ', icon: X, checked: 'peer-checked:border-destructive peer-checked:bg-destructive/10 peer-checked:text-destructive' },
] as const

// The scroll margin keeps a focused control clear of the footer that stays on screen.
const RADIO = 'peer absolute inset-0 size-full cursor-pointer opacity-0 scroll-mb-24'
const CHIP =
  'border-input peer-checked:font-medium peer-focus-visible:ring-ring/50 flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm transition-colors duration-150 peer-focus-visible:ring-[3px] peer-disabled:opacity-60 motion-reduce:transition-none'

export function AttendanceRow({ student, row, error, disabled, onChange }: Props) {
  const { id, full_name: name, in_class } = student
  const errorId = `absence-error-${id}`
  const described = error === null ? undefined : errorId
  const toggleId = `attendance-toggle-${id}`
  // The pressed button is replaced by its opposite, so the focus follows it there.
  const toggle = (status: DraftRow['status']) => {
    onChange({ ...row, status })
    setTimeout(() => document.getElementById(toggleId)?.focus(), 0)
  }

  if (row.status === 'skipped')
    return (
      <li className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div className="min-w-0">
          <p className="text-muted-foreground font-medium break-words">{name}</p>
          <p className="text-muted-foreground text-xs">Không tính buổi này</p>
        </div>
        <Button id={toggleId} type="button" variant="ghost" className="min-h-11 scroll-mb-24" disabled={disabled} aria-label={`Tính lại ${name}`} onClick={() => toggle('present')}>
          Tính lại
        </Button>
      </li>
    )

  return (
    <li className="py-3">
      <fieldset disabled={disabled} className="space-y-2">
        <legend className="float-left mb-2 w-full font-medium break-words">
          {name}
          {!in_class && <span className="text-muted-foreground ml-2 text-xs font-normal">Đã rời lớp</span>}
        </legend>
        <div className="clear-both flex flex-wrap items-center gap-2">
          {CHOICES.map(({ status, label, icon: Icon, checked }) => (
            <label key={status} className="relative">
              <input type="radio" name={`attendance-${id}`} checked={row.status === status} onChange={() => onChange({ ...row, status })} className={RADIO} />
              <span className={`${CHIP} ${checked}`}>
                <Icon className="size-4" aria-hidden />
                {label}
              </span>
            </label>
          ))}
          <Button
            id={toggleId}
            type="button"
            variant="ghost"
            className="text-muted-foreground ml-auto min-h-11 scroll-mb-24 px-2 text-xs"
            aria-label={`Không tính em này: ${name}`}
            onClick={() => toggle('skipped')}
          >
            <span>
              Không tính<span className="max-sm:hidden"> em này</span>
            </span>
          </Button>
        </div>
        {row.status === 'absent' && (
          <div className="space-y-2">
            <div role="radiogroup" aria-label={`Lý do nghỉ của ${name}`} aria-describedby={described} className="flex flex-wrap gap-2">
              {ABSENCE_REASONS.map(({ value, label }, index) => (
                <label key={value} className="relative">
                  <input
                    type="radio"
                    id={index === 0 ? fieldId(id, 'reason') : undefined}
                    name={`absence-reason-${id}`}
                    checked={row.reason === value}
                    onChange={() => onChange({ ...row, reason: value })}
                    className={RADIO}
                  />
                  <span className={`${CHIP} peer-checked:border-primary peer-checked:bg-primary-soft peer-checked:text-primary-soft-foreground`}>{label}</span>
                </label>
              ))}
            </div>
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground">Ghi thêm{row.reason === 'other' ? ' (bắt buộc)' : ''}</span>
              <Input
                id={fieldId(id, 'note')}
                value={row.note}
                maxLength={ABSENCE_NOTE_MAX}
                aria-invalid={error?.field === 'note' || undefined}
                aria-describedby={described}
                onChange={(event) => onChange({ ...row, note: event.target.value })}
                className="min-h-11 scroll-mb-24"
              />
            </label>
            {error !== null && (
              <p id={errorId} role="alert" className="text-destructive text-sm">
                {error.text}
              </p>
            )}
          </div>
        )}
      </fieldset>
    </li>
  )
}
