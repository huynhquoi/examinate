---
phase: 4
title: "Trang admin"
status: code-complete
effort: 5h
---

# Phase 4 — Trang admin `/admin/vocab-books`

## Context Links
- [staff-app.tsx](../../src/routes/staff/staff-app.tsx) · [admin-shell.tsx](../../src/routes/staff/admin-shell.tsx) · [xlsx-update-api.ts](../../src/features/teacher/edit/xlsx-update-api.ts)

## Overview
Bảng các sổ + khu nhập nhiều file cùng lúc.

## Requirements
- Bảng: tên, số từ, cập nhật lúc, công tắc Hiện/Ẩn, đổi tên, xoá (hộp xác nhận nêu rõ học viên giữ từ đã học).
- Nhập: chọn nhiều `.xlsx`; mỗi file một thẻ: tên sổ (mặc định = tên file bỏ đuôi, sửa được), "Sổ mới" hoặc "Cập nhật sổ có sẵn",
  số thêm/sửa/xoá, lỗi kèm số dòng + nút chép lỗi.
- Nút "Nhập N sổ" chỉ tính file không lỗi. Chạy LẦN LƯỢT, file hỏng không chặn file sau, mỗi file hiện kết quả riêng.
- Cảnh báo nổi bật khi bản cập nhật xoá > 10% số từ (dễ là nhầm tên sổ), phải bấm xác nhận riêng.
- Hai file cùng tên sổ trong một lần chọn → chặn trước khi gửi.
- Nút tải file mẫu 17 cột (sinh sẵn, một dòng ví dụ tự đặt).
- Có đủ trạng thái đang tải, trống, lỗi; dùng được trên điện thoại.

## Architecture
`features/teacher/vocab-books/`: `vocab-books-api.ts`, `use-vocab-books.ts` (TanStack Query), `use-vocab-book-import.ts` (hàng đợi file), `components/`.

## Related Code Files
- Tạo: thư mục trên, `src/routes/admin/vocab-books.tsx`, `scripts/generate-vocab-book-template.ts`
- Sửa: `staff-app.tsx`, `admin-shell.tsx`, `src/routes/admin/admin-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`
- `.gitignore` chặn `*.xlsx`: làm theo cách đang phát file mẫu nhập đề, không ép commit file Excel.

## Implementation Steps
1. API + danh sách + ẩn/hiện/đổi tên/xoá.
2. Hàng đợi nhập, thẻ xem trước, cảnh báo xoá nhiều.
3. Route, menu, breadcrumb, file mẫu.
4. Chạy tay: 7 file thật cùng lúc, một file hỏng, nhập lại lần hai.

## Todo
- [x] Bảng sổ  - [x] Nhập nhiều file  - [x] File mẫu  - [x] Chạy tay

## Success Criteria
- Nhập 7 file trong một lần thao tác; nhập lại báo 0 thay đổi; giáo viên không thấy menu này.

## Risks
- Đóng tab giữa chừng: mỗi sổ là một transaction nên sổ đã xong vẫn đúng; nhập lại phần còn thiếu.

## Security
Guard route chỉ để hiển thị; chặn thật ở `requireRole`.

## Next Steps
Phase 6.
