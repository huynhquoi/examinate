---
title: "Trang Người dùng và chi tiết học viên"
description: "Ba đợt: lọc và thao tác ở trang Người dùng; chi tiết học viên 6 tab; từ vựng, lịch hoạt động và ghi chú."
status: in_progress
priority: P2
effort: L
branch: feat/tu-vung-lich-ghi-chu-hoc-vien
tags: [feature, admin, teacher, frontend, database]
blockedBy: [261229-1514-toi-uu-tong-quan-admin]
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-29
---

# Trang Người dùng và chi tiết học viên

Nguồn: [biên bản thiết kế đã duyệt](../reports/brainstorm-261229-1545-nguoi-dung-va-chi-tiet-hoc-vien.md). Đọc biên bản trước, kế hoạch này chỉ nói cách làm.

## Phases

| Phase | Name | Cỡ | Phụ thuộc | Status |
|---|---|---|---|---|
| 01 | [Đợt A: trang Người dùng](phase-01-trang-nguoi-dung.md) | M | kế hoạch Tổng quan đã vào `main` | Đã merge `main` (PR #16, 689f5f7), chưa deploy |
| 02 | [Đợt B: chi tiết học viên](phase-02-chi-tiet-hoc-vien.md) | L | kế hoạch Tổng quan đã vào `main` | Đã merge `main` (PR #16, 689f5f7), chưa deploy |
| 03 | [Đợt C: từ vựng, lịch, ghi chú](phase-03-tu-vung-lich-ghi-chu.md) | L | 02 | Code và kiểm thử xong, chưa deploy |

Phải chờ kế hoạch Tổng quan vì hai bên cùng sửa `page-header.tsx`, `bulk-action-bar.tsx`, `CLAUDE.md`, `schema-invariants.sql`, `verify-role-matrix.ts`, và đợt B/C dùng lại thẻ của Tổng quan. Đợt A và B độc lập về tính năng nhưng cùng sửa ba file kiểm/tài liệu cuối, nên làm lần lượt.

## Quy tắc chung cho cả ba đợt

- **Mỗi RPC cho `authenticated` tự kiểm quyền trong hàm** (NEVER #11): `is_admin()` ở đợt A; `can_view_student()` ở đợt B/C, không viết lại điều kiện. `security definer`, `set search_path = ''`, `revoke` khỏi `public, anon`.
- Không cấp quyền trực tiếp cho hàm đang chỉ dành cho `service_role` (`vocab_stats`, `student_home_progress`, `student_assignments`…): viết hàm bọc.
- Không RPC nào trả nội dung câu hỏi, đáp án, giải thích, transcript (NEVER #2) hay nghĩa của từ.
- Mỗi RPC mới có test: admin được; giáo viên của lớp được (đợt B/C); giáo viên lớp khác, học viên, tài khoản bị khoá, `anon` bị chặn.
- Ngày tính theo giờ VN (`Asia/Saigon`). Mỗi migration chỉ thêm, bản web cũ vẫn chạy khi DB đã lên trước.

## Không làm

Drawer, xuất Excel, lưu trữ học viên, mời hàng loạt, giao bài cho riêng một em.

## Đo thành công

- Vai trò và trạng thái lọc kết hợp được; số trên mỗi ô bằng số hàng sau khi bấm (có test SQL).
- F5 và Back giữ đúng tab, bộ lọc, trang.
- Giáo viên lớp khác bị chặn ở mọi hàm mới (`verify:role-matrix`).
- Không tràn ngang ở 375, 768, 1440px, sáng và tối, trên cả `/students/:id` và `/admin/students/:id`.
- `verify:student-bundle` xanh; mỗi RPC dưới 300 ms trên dữ liệu local đã nhân lớn.

## Deploy

Mỗi đợt một migration, đứng sau `20270106090000`. Đợt A, B: `db push` → Vercel. Đợt C: `db push` → function `vocab` → Vercel. Migration đợt C phải lên trước function, nếu không nhật ký ôn từ ghi lỗi (lỗi này chỉ log, chuỗi ngày sẽ thiếu mà không ai thấy). Runbook ghi vào `docs/deployment.md` ở từng đợt.
