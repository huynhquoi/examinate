import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatVnd, parseVnd } from './format-vnd'

type Props = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  disabled: boolean
  // Shown in place of the formatted amount when the number is readable but not allowed here.
  problem?: string | null
}

export function VndField({ id, label, value, onChange, disabled, problem = null }: Props) {
  const amount = parseVnd(value)
  const error = value.trim() === '' ? null : amount === null ? 'Nhập số tiền nguyên, tối đa 1.000.000.000 đ.' : problem
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        required
        value={value}
        disabled={disabled}
        aria-invalid={error !== null}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-hint`} aria-live="polite" className={error ? 'text-destructive text-sm' : 'text-muted-foreground text-sm tabular-nums'}>
        {error ?? (amount === null ? 'Ví dụ: 1.500.000' : formatVnd(amount))}
      </p>
    </div>
  )
}
