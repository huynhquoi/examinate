---
title: "Sổ ghi chú trong công cụ giáo viên"
description: "Giáo viên/admin viết ghi chú có định dạng cho từng câu ở màn Luyện tập; sổ hiện bên phải, lưu trên server, chỉ người viết đọc được."
status: completed
priority: P2
effort: 14h
branch: feat/so-ghi-chu-giao-vien
tags: [feature, database, frontend]
blockedBy: [261224-1908-phan-quyen-admin-teacher-student]
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-24
---

# Sổ ghi chú trong công cụ giáo viên

Thiết kế đã chốt: [biên bản brainstorm](../reports/brainstorm-261224-2134-so-ghi-chu-cong-cu-giao-vien.md). Đừng bàn lại các điểm trong bảng "Quyết định đã chốt" của biên bản.

## Phụ thuộc

Cần `profiles`, `app_role()`, `is_admin()` của kế hoạch phân quyền (PR #13). Tách nhánh `feat/so-ghi-chu-giao-vien` từ `main` SAU khi PR #13 được merge. Migration mới phải có timestamp sau `20261229090000`.

## Phase

| # | Phase | Việc chính | Ước lượng | Trạng thái |
|---|-------|-----------|-----------|-----------|
| 01 | [Database](phase-01-bang-ghi-chu-va-rls.md) | Bảng `teacher_question_notes`, trigger điền số câu, RLS, test SQL | 3h | completed |
| 02 | [Dữ liệu và ô soạn thảo](phase-02-du-lieu-va-o-soan-thao.md) | Tiptap, hook đọc/ghi + tự lưu, guard bundle | 5h | completed |
| 03 | [Khung sổ](phase-03-khung-so-ben-phai.md) | Nút mở sổ, khung bên phải, tab Ghi chú / Sổ, tài liệu | 6h | completed |

Thứ tự: 01 → 02 → 03. Mỗi phase một commit.

## Ràng buộc xuyên suốt

- Client KHÔNG đọc `questions`/`question_groups` (NEVER #2): số câu, part, đề do trigger điền vào hàng ghi chú.
- Không TanStack Query trong phần này (màn Luyện tập thuộc khung học viên); state là React state thuần.
- Tiptap và mọi file của sổ chỉ nằm trong chunk nạp động; `verify:student-bundle` phải chặn được nếu lọt.
- Role chỉ kiểm bằng `app_role()`/`is_admin()` trong policy. Ẩn nút ở client chỉ để hiển thị.
- File < 200 dòng, comment tiếng Anh một dòng, commit tiếng Việt không trailer.

## Đo thành công

- Viết ghi chú câu bất kỳ, tải lại trang hoặc đăng nhập máy khác: còn nguyên định dạng.
- Học viên: không có nút; đọc/ghi thẳng bảng bị RLS chặn. Giáo viên A không thấy ghi chú của B.
- `verify:all`, `verify:student-bundle`, build, tsc, eslint xanh.

## Ngoài phạm vi

Bộ đếm "50/50", ghim, kéo đổi độ rộng, sổ ở màn Thi thử/xem lại/lịch sử, sổ gộp mọi đề, chia sẻ ghi chú cho học viên.
