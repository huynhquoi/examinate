/**
 * Sheet "[Chi tiết]" ở lưới đáp án — tái dùng `ui/sheet.tsx` + `ReviewGroupCard`
 * (phase 02) NGUYÊN VẸN: mở ĐÚNG group chứa câu vừa bấm, đủ ngữ cảnh (ảnh/audio/
 * đoạn văn/transcript/giải thích), không phải một câu trơ trọi.
 *
 * GOTCHA (CLAUDE.md): `ui/button.tsx` không `forwardRef`, nhưng ở đây KHÔNG dùng
 * `SheetTrigger` — `open` do component cha (`practice-result-view.tsx`) điều khiển
 * qua state dùng chung cho MỌI ô [Chi tiết] (không phải một trigger riêng từng ô),
 * nên gotcha đó không áp dụng.
 *
 * Ghi đè bề rộng mặc định 260px của khuôn drawer trái (`ui/sheet.tsx`, dùng cho nav
 * app-shell) — CHỈ đổi width/padding, GIỮ NGUYÊN hướng trượt trái/`left-0`: đổi
 * sang phải sẽ chồng thêm class `slide-in-from-right` lên `slide-in-from-left` có
 * sẵn mà `twMerge` không giải xung đột được (hai utility khác nhóm, không phải
 * cùng thuộc tính) — rủi ro không đáng để đổi hướng.
 */
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { ReviewGroupCard } from '@/features/result/components/review-group-card'
import type { ReviewGroup, ReviewQuestion } from '@/features/result/result-types'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  group: ReviewGroup | null
  items: ReviewQuestion[]
}

export function QuestionDetailSheet({ open, onOpenChange, group, items }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full max-w-none overflow-y-auto p-4 sm:max-w-2xl sm:p-6">
        <SheetTitle>Chi tiết câu hỏi</SheetTitle>
        {group !== null && <ReviewGroupCard group={group} items={items} registerRef={() => {}} />}
      </SheetContent>
    </Sheet>
  )
}
