# Phase 5: Đợt 2, danh sách đề và nhập đề

## Context Links
- [phase 4](./phase-04-dot-2-du-lieu-de-va-so-tu.md) · `src/routes/admin/exams.tsx`, `import-exam.tsx`, `src/features/teacher/import/use-exam-import.ts`, `use-exams.ts`, `use-exam-tags.ts`

## Overview
- Ưu tiên: P2 · Trạng thái: Xong, đã commit local, chưa deploy
- Lọc và thao tác nhiều đề; nhập đề theo từng bước.

## Key Insights
- Số đề khoảng trăm: giữ lọc phía client, chỉ chuyển trạng thái lên URL.
- RLS đã cho admin sửa đề và gắn tag cho đề của mình, nên thao tác hàng loạt không cần function mới.
- Bật lại đề là lộ cả đáp án và transcript cho học viên; cảnh báo ở `exam-visibility-toggle.tsx` phải áp dụng cả khi bật nhiều đề.
- `import-exam.tsx:129` báo đề mới "CHƯA mở, sinh link": sai, đề hiện ngay và không còn link.

## Requirements
- Lọc: Hiện/Ẩn, tag (AND như cũ), Cần kiểm tra. Dòng cần kiểm tra ghi rõ thiếu bao nhiêu giải thích, transcript.
- Hàng loạt: ẩn, hiện, gắn một tag có sẵn hoặc tag mới.
- Nhập đề 4 bước: File Excel → Media → Kiểm tra → Xác nhận. Ô "Ẩn sau khi nhập" ở bước cuối, mặc định không tick.

## Architecture
- Ẩn/hiện: một câu `update exams … in (ids)`. Gắn tag: một lần upsert `exam_tags`, bỏ qua cặp đã có.
- Các bước chỉ là lớp hiển thị trên `useExamImport`; state vẫn ở một hook nên lùi bước không mất file. Không đưa bước lên URL, vì F5 làm mất file đã chọn.
- `submit(hidden)` gửi `isDisabled`. Nếu yêu cầu ẩn mà response không xác nhận: ẩn ngay bằng câu update sẵn có và báo lỗi rõ.

## Related Code Files
- Tạo: `src/features/teacher/exams/` (`exam-bulk-actions.tsx`, `use-exam-bulk.ts`, `use-exam-review-status.ts`), `src/features/teacher/import/components/import-steps.tsx`
- Sửa: `exams.tsx`, `exam-row.tsx`, `exam-list-toolbar.tsx`, `import-exam.tsx`, `use-exam-import.ts`, `import-api.ts`, `overview-todo.tsx`
- Xoá: không

## Implementation Steps
1. Chuyển danh sách đề sang `useTableParams`, thêm bộ lọc và nhãn.
2. Thanh hàng loạt; hiện nhiều đề phải qua hộp thoại cảnh báo và liệt kê tên đề.
3. Chia bước nhập đề; bước sau khoá tới khi bước trước hợp lệ. Bảng đối chiếu và danh sách lỗi kèm số dòng giữ nguyên.
4. Ô ẩn và câu chữ: "Học viên thấy đề ngay sau khi nhập" hoặc "Đề được ẩn, bật lại ở trang Đề thi".
5. Tổng quan: "N đề cần kiểm tra" → `/admin/exams?review=1`.
6. Thử nhập một đề giả có tick và không tick trên local.

## Todo List
- [x] Bộ lọc trên URL
- [x] Hàng loạt
- [x] Nhập theo bước và ô ẩn
- [x] Sửa câu sai

Đã thử trên trình duyệt local (2026-12-29, script tự xoá dữ liệu): nhập có tick ẩn (chọn media) và không tick (cắt băng); học viên không thấy đề ẩn ở `/practice`, `/dictation` hay URL trực tiếp, vẫn thấy đề hiện; lọc, gắn tag, ẩn và hiện hàng loạt với 2 đề.

Chưa thử: mất mạng giữa chừng khi ẩn 10 đề (ẩn là một câu `update` duy nhất). Trang chủ học viên không hiện đề ẩn, nhưng cũng không hiện đề đối chứng nên phép kiểm ở đó yếu. Bộ lọc "Cần kiểm tra" trên trình duyệt mới chỉ xác nhận mở được; số đếm do `test:exam-review` kiểm.

## Success Criteria
- Đề nhập có tick ẩn không xuất hiện ở `/practice`, `/dictation`, trang chủ học viên.
- Hỏng mạng giữa chừng khi ẩn 10 đề: hoặc cả 10 đổi, hoặc không đề nào.

## Risk Assessment
- Làm hỏng luồng cắt băng (`TapeCutterPanel`) khi chia bước: thử cả đường có và không cắt băng.

## Security Considerations
- Không commit file đề dùng để thử. Quyền vẫn do RLS.

## Next Steps
- Deploy đợt 2 nằm ở phase 6.
