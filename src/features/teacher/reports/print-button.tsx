import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function PrintButton({ onPrint, disabled }: { onPrint: () => void; disabled?: boolean }) {
  return (
    <Button type="button" variant="outline" onClick={onPrint} disabled={disabled}>
      <Printer aria-hidden />
      In hoặc lưu PDF
    </Button>
  )
}

export const PRINT_HINT = 'Trong hộp thoại in, tắt "Đầu trang và chân trang" để giấy không có ngày giờ và địa chỉ web.'
