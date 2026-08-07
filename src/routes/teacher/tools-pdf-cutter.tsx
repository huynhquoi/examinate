/**
 * Công cụ cắt trang PDF — trang mỏng, mọi logic nằm ở `PdfCutterPanel`.
 */
import { PdfCutterPanel } from '@/features/teacher/tools/pdf-cutter/pdf-cutter-panel'

export function TeacherToolsPdfCutter() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Cắt trang PDF</h1>
        <p className="text-muted-foreground mt-0.5 text-sm">
          File không rời máy bạn — mọi thứ chạy trong trình duyệt.
        </p>
      </div>

      <PdfCutterPanel />
    </div>
  )
}
