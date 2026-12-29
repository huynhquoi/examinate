import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { endOfDay, formatDateTime } from './assignment-status'

type Props = { value: string; min: string; disabled: boolean; onChange: (value: string) => void }

export function AssignmentDueField({ value, min, disabled, onChange }: Props) {
  const due = endOfDay(value)
  return (
    <div className="space-y-1.5">
      <Label htmlFor="assignment-due">Hạn nộp</Label>
      <Input
        id="assignment-due"
        type="date"
        required
        min={min}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
      {due && <p className="text-muted-foreground text-xs">Hết hạn lúc {formatDateTime(due)}. Nộp sau đó vẫn được, ghi là trễ.</p>}
    </div>
  )
}
