# Brainstorm — Bảng danh sách đề `/teacher/exams`

## Yêu cầu
Đổi danh sách card thành bảng: cột Tên, Trạng thái, Ngày tạo, Tag (thêm/bỏ tag tại chỗ), menu 3 chấm.
Thanh action phía trên: tìm theo tên + lọc theo tag.

## Các hướng đã xét
- **A. `Table` shadcn có sẵn + lọc client-side** — `useExams()` đã tải toàn bộ đề kèm tag, quy mô vài chục đề; không thêm dependency, cùng pattern bảng học sinh. **CHỌN.**
- B. TanStack Table — thêm dependency cho 5 cột/<100 dòng, thừa.
- C. Giữ card + thêm toolbar — không đúng yêu cầu.

## Quyết định
- Lọc tag: chọn NHIỀU, đề phải chứa TẤT CẢ tag đã chọn (AND). Danh sách tag để chọn = tag đang gắn trên các đề.
- Tag trong bảng: thêm (+) và bỏ (× trên chip). Tách phần chip+popover khỏi `ExamTagEditor` thành component nhận tag qua props (từ `useExams`) — tránh N query `useExamTags` cho N dòng. Trang sửa đề giữ nguyên `ExamTagEditor` (wrapper fetch).
- Tên đề là link sang trang sửa; bỏ click cả dòng (hết cần `stopPropagation` rải rác). Menu vẫn giữ mục "Sửa".
- Xác nhận Hiện đề / Xoá đề: dòng phụ `colSpan` ngay dưới dòng đề, tái dùng component `hideTrigger`.
- Trạng thái lọc: state tạm, rời trang là mất, KHÔNG query string.
- Sắp xếp: mới nhất trước, không sort theo cột.
- Ngày tạo: `dd/MM/yyyy`.
- Gộp vào PR #3 (nhánh `fix/exam-row-edit-in-menu`).

## Cần để ý
- `button.tsx` đóng băng, không `forwardRef` → trigger Radix áp `buttonVariants` trực tiếp, không `asChild`.
- Không sửa file trong `src/components/ui/`.
- Bảng ở màn hẹp: `Table` đã có `overflow-x-auto`, cuộn ngang trong khung bảng, không cuộn cả trang.

## Đo thành công
- Tìm theo tên + chọn nhiều tag lọc đúng (AND); không khớp → thông báo rỗng riêng.
- Thêm/bỏ tag ở bảng cập nhật dòng; trang sửa đề vẫn chạy như cũ.
- `tsc`, `eslint`, `build`, `verify:student-bundle` xanh.
