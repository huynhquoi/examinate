/**
 * Tạo một link lớp: nhãn · lớp · hạn · số lượt.
 *
 * `max_uses` TỰ ĐIỀN theo lớp đã chọn, và GV sửa được. Lỗi thường gặp nhất khi tự gõ
 * cap là đặt nhỏ hơn lớp, và nó chỉ lộ ra lúc em cuối cùng bị chặn — giữa buổi thi.
 * Dữ liệu đã nằm sẵn ở trang này (`useStudents`), nên tự điền chặn đúng lỗi đó mà
 * không lấy đi quyền quyết định.
 *
 * `max_uses` và `expires_at` (chọn qua `select` "Hết hạn sau") LUÔN hiện ở đây, không
 * giấu sau mục "nâng cao" — đó là hai cái phanh DUY NHẤT của `join-exam`, endpoint ghi
 * mở cho `anon` (§9, CLAUDE.md).
 */
import { useState } from 'react'
import { Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { classLabels, MAX_USES_CEILING, suggestMaxUses } from '../exam-link-status'
import type { Student } from '../use-students'
import { EXPIRY_PRESETS, type CreateLinkInput } from '../use-exam-links'

type Props = {
  students: Student[]
  pending: boolean
  onCreate: (input: CreateLinkInput) => void
}

// shadcn KHÔNG thêm primitive `select` (phase 01): thay 5 `<select>` native bằng Radix
// combobox là đổi hành vi bàn phím/mobile, ngoài phạm vi thuần-visual của plan này.
const SELECT_FIELD =
  'h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'

export function CreateLinkForm({ students, pending, onCreate }: Props) {
  const classes = classLabels(students)

  const [label, setLabel] = useState('')
  const [classLabel, setClassLabel] = useState<string | null>(null)
  const [hours, setHours] = useState<number>(EXPIRY_PRESETS[0].hours)

  /**
   * `null` = GV chưa gõ tay, dùng số gợi ý. Giữ riêng thay vì đồng bộ hai chiều: nếu
   * ghi số gợi ý vào state ngay thì đổi lớp sau đó không cập nhật được nữa mà không
   * ghi đè mất con số GV đã gõ.
   */
  const [maxUsesTyped, setMaxUsesTyped] = useState<number | null>(null)
  const suggested = suggestMaxUses(students, classLabel)
  const maxUses = maxUsesTyped ?? suggested

  const submit = () => {
    const trimmed = label.trim()
    onCreate({
      label: trimmed === '' ? null : trimmed,
      classLabel,
      hours,
      maxUses,
    })
    setLabel('')
    setMaxUsesTyped(null)
  }

  return (
    <Card>
      <CardContent className="space-y-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Link2 className="size-4" />
            Tạo link cho lớp
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Một link cho cả lớp. Học sinh mở link, nhập họ tên, là vào bài.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="flex flex-wrap items-end gap-4"
        >
          <div className="space-y-1">
            <Label htmlFor="link-label" className="text-xs">
              Tên link (tuỳ chọn)
            </Label>
            <Input
              id="link-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Buổi chiều 5/8"
              maxLength={80}
              className="w-44"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="link-class" className="text-xs">
              Lớp
            </Label>
            <select
              id="link-class"
              value={classLabel ?? ''}
              onChange={(e) => setClassLabel(e.target.value === '' ? null : e.target.value)}
              className={SELECT_FIELD}
            >
              <option value="">Cả danh sách</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="link-hours" className="text-xs">
              Hết hạn sau
            </Label>
            <select
              id="link-hours"
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className={SELECT_FIELD}
            >
              {EXPIRY_PRESETS.map((p) => (
                <option key={p.hours} value={p.hours}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="link-max-uses" className="text-xs">
              Số lượt
            </Label>
            <Input
              id="link-max-uses"
              type="number"
              min={1}
              max={MAX_USES_CEILING}
              value={maxUses}
              onChange={(e) => {
                const n = Number(e.target.value)
                setMaxUsesTyped(Number.isFinite(n) && n > 0 ? n : null)
              }}
              className="w-24"
            />
          </div>

          <Button type="submit" disabled={pending}>
            {pending ? 'Đang tạo…' : 'Tạo link'}
          </Button>
        </form>

        <p className="text-xs text-muted-foreground">
          {maxUsesTyped === null ? (
            <>
              Số lượt tự điền theo {classLabel === null ? 'cả danh sách' : `lớp ${classLabel}`} (
              {suggested} em) — sửa được.
            </>
          ) : (
            <>
              Đang dùng số bạn gõ ({maxUsesTyped}). Gợi ý theo danh sách là {suggested}.
            </>
          )}{' '}
          Hết hạn chỉ chặn việc VÀO. Em nào đã bắt đầu thì vẫn làm hết giờ của mình.
        </p>
      </CardContent>
    </Card>
  )
}
