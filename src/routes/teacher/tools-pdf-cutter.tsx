/**
 * Công cụ cắt trang PDF — trang mỏng, mọi logic nằm ở `PdfCutterPanel`.
 */
import { PdfCutterPanel } from '@/features/teacher/tools/pdf-cutter/pdf-cutter-panel'

export function TeacherToolsPdfCutter() {
  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-xl font-bold">Cắt trang PDF</h1>
        <p className="text-muted-foreground mt-0.5 text-sm">
          File không rời máy bạn — mọi thứ chạy trong trình duyệt.
        </p>
      </div>

      <PdfCutterPanel />
    </div>
  )
}
