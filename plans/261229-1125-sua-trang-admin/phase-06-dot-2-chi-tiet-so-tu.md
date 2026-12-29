# Phase 6: Đợt 2, trang chi tiết sổ từ

## Context Links
- [phase 4](./phase-04-dot-2-du-lieu-de-va-so-tu.md) · `src/routes/admin/vocab-books.tsx`, `src/features/teacher/vocab-books/`

## Overview
- Ưu tiên: P2 · Trạng thái: Xong, đã commit local, chưa deploy
- Xem, tìm và sửa từng từ; khép đợt 2.

## Key Insights
- Nghĩa và mẹo phần lớn do AI viết, admin cần sửa nhanh một từ mà không nhập lại cả file.
- Nhập lại Excel vẫn là nguồn chính và ghi đè bản sửa tay.

## Requirements
- `/admin/vocab-books/:bookId`: tìm theo từ hoặc nghĩa; lọc Part, cấp độ, "Đã sửa tay"; phân trang server.
- Hộp thoại sửa: headword chỉ đọc kèm lý do; các trường khác sửa được.
- Bản xem trước khi nhập báo số từ sửa tay sẽ bị ghi đè và vài ví dụ.

## Architecture
- `use-vocab-book-words.ts` với key gồm bookId và bộ lọc; giữ trang cũ khi tải trang mới. Sửa xong invalidate danh sách từ và danh sách sổ.

## Related Code Files
- Tạo: `src/routes/admin/vocab-book-detail.tsx`, `src/features/teacher/vocab-books/use-vocab-book-words.ts`, `components/book-words-table.tsx`, `components/book-word-edit-dialog.tsx`
- Sửa: `vocab-books-api.ts`, `vocab-books.tsx`, component xem trước nhập sổ, `staff-app.tsx`, `admin-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`, `docs/deployment.md`, `CLAUDE.md` (§4 `vocab_book_words`)
- Xoá: không

## Implementation Steps
1. Route, breadcrumb, link từ danh sách sổ.
2. Bảng và bộ lọc trên khung phase 2.
3. Hộp thoại sửa, lỗi hiện tại đúng ô. Ghi chú: thẻ học viên đã học không đổi.
4. Cảnh báo ghi đè ở bước xem trước.
5. Mục deploy đợt 2: `db push` → `import-exam vocab-books` → Vercel. Nhấn mạnh thứ tự này vì cờ ẩn phụ thuộc nó.
6. `verify:all`, thử tay trên local, review.

## Todo List
- [x] Trang chi tiết
- [x] Sửa từ
- [x] Cảnh báo ghi đè
- [x] Tài liệu, kiểm thử, review đợt 2

Đã thử trên trình duyệt local sau bản sửa cuối của reviewer (2026-12-29): tìm, lọc, sửa từ, lỗi ngay dưới ô; học viên mở sổ thấy nghĩa mới; nhập lại file cũ có cảnh báo ghi đè; URL sổ sai báo không thấy; 375px không tràn ngang. Ca đổi từ sau khi xem trước (409 `stale_preview`) do `verify:vocab-books-fn` kiểm.

## Success Criteria
- Sửa nghĩa một từ → học viên mở sổ thấy nghĩa mới. Nhập lại file cũ → preview báo đúng từ đó.

## Risk Assessment
- Tên sổ hoặc bộ lọc không tồn tại trên URL → trang báo không thấy, có đường về danh sách.

## Security Considerations
- Không thêm nút xuất hay chép cả sổ. Test không dùng câu ví dụ thật.

## Next Steps
- Đợt 3.
