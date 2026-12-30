import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Props = { value: string; max: number | undefined; disabled: boolean; onChange: (value: string) => void }

export function AssignmentWordsField({ value, max, disabled, onChange }: Props) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="assignment-words">Số từ mới cần học</Label>
      <Input
        id="assignment-words"
        type="number"
        inputMode="numeric"
        required
        min={1}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className="text-muted-foreground text-xs">
        {max !== undefined && `Từ 1 đến ${max}. `}Chỉ tính từ học lần đầu sau khi giao. Em nào còn ít từ chưa học hơn số này thì học hết sổ là xong.
      </p>
    </div>
  )
}
