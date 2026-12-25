---
title: "Phân quyền admin / teacher / student"
description: "Thêm 3 role lồng nhau, đăng nhập Google + mật khẩu cho mọi người dùng, lớp học, khu /admin và quản lý người dùng."
status: in-progress
priority: P1
effort: 58h
branch: feat/phan-quyen-admin-teacher-student
tags: [feature, auth, database, backend, frontend, critical]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-24
---

# Phân quyền admin / teacher / student

## Overview

Thêm 3 role lồng nhau (admin ⊃ teacher ⊃ student), chuyển mọi người dùng sang tài khoản Supabase Auth
(Google là chính, mật khẩu do GV/admin cấp là dự phòng), thêm lớp học, tách khu `/admin/*` và trang quản lý người dùng.

- Thiết kế: [báo cáo brainstorm](../reports/brainstorm-261224-1908-phan-quyen-admin-teacher-student.md)
- Rà soát kế hoạch (bằng chứng từ DB local + mã nguồn Supabase Auth): [báo cáo rà soát](./reports/review-261224-1924-ra-soat-ke-hoach.md)

Ngoài phạm vi: từ vựng hệ thống, thống kê mới, giao đề có hạn, nhiều admin dùng chung kho đề.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Role và khoá quyền](./phase-01-role-va-khoa-quyen.md) | Code xong, chờ deploy |
| 2 | [Tài khoản học viên phía server](./phase-02-tai-khoan-hoc-vien-phia-server.md) | Code xong, chờ deploy |
| 3 | [Đăng nhập Google và mật khẩu](./phase-03-dang-nhap-google-va-mat-khau.md) | Code xong, chờ deploy |
| 4 | [Gỡ đăng nhập bằng tên](./phase-04-go-dang-nhap-bang-ten.md) | Code xong, chờ deploy |
| 5 | [Lớp học và tiến độ theo lớp](./phase-05-lop-hoc-va-tien-do-theo-lop.md) | Code xong, chờ deploy |
| 6 | [Khu admin và quản lý người dùng](./phase-06-khu-admin-va-quan-ly-nguoi-dung.md) | Code xong, chờ deploy |

## Quyết định đã chốt

- Role ở `profiles.role`, chỉ service_role ghi. Không có hàng `profiles`, hoặc bị vô hiệu = không có quyền gì.
- Mọi gate server đọc role từ DB mỗi request: `requireRole()` (Edge), `app_role()` / `is_admin()` (SQL).
- **Một admin.** Giao diện chỉ tạo giáo viên và đổi teacher ↔ student; thêm admin bằng SQL theo runbook.
- `students.id` giữ nguyên; tài khoản gắn qua `students.user_id`. GV/admin cũng có một hàng `students` để làm bài.
- `studentId` suy từ JWT, không bao giờ từ body. Đăng ký tự do vẫn tắt.
- Mỗi học viên một lớp. Lớp còn học viên thì KHÔNG xoá được.
- Kho đề chung, vẫn dùng `is_disabled`.
- Admin ở `/admin/*`; giáo viên ở `/` như học sinh, thêm `/classes`, `/students` (đổi 2026-12-24, xem [báo cáo](../reports/brainstorm-261224-2117-tach-khu-admin-va-giao-vien.md)); dùng chung một chunk quản lý (nơi duy nhất có TanStack Query).
- Chuyển tiếp: phase 2–3 `resolveIdentity` nhận cả JWT lẫn `identityToken`; phase 4 gỡ đường cũ.

## Ma trận quyền (đích sau phase 6)

| Việc | student | teacher | admin |
|---|---|---|---|
| Làm bài, lịch sử, sổ từ của chính mình | ✓ | ✓ | ✓ |
| Tạo lớp; tạo/sửa học viên lớp mình; xem tiến độ lớp mình | – | ✓ | ✓ (mọi lớp) |
| Nhập/sửa/xoá đề, tag, bảng điểm, dashboard luyện tập | – | – | ✓ |
| Tạo giáo viên, đổi role, vô hiệu hoá, chuyển chủ lớp | – | – | ✓ |

## Dependencies

- Thứ tự cứng 1 → 2 → 3 → 4 → 5 → 6. Phase 1 PHẢI lên prod trước khi bật Google hay tạo tài khoản không phải admin.
- Mỗi phase deploy riêng: `db push` → Edge Functions → Vercel (trừ phase 4: function trước, `db push` sau).
- Timestamp migration trong các phase là dự kiến; đổi theo ngày thực tế, luôn lớn hơn `20261224150000`.

## Việc chủ dự án làm trên máy cá nhân

Máy này chỉ chạy local; mọi thao tác prod do chủ dự án làm theo `docs/deployment.md`.

- Mỗi phase: `db push`, `functions deploy`, `config push` (phase 2), merge `--no-ff` và deploy Vercel.
- Phase 2: tạo OAuth client trên Google Cloud; đặt biến `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` trước khi `config push`; thử đăng nhập Google.
- Phase 2 → 3: điền email cho học viên hiện có.
- Phase 4: chạy câu đếm học viên chưa có tài khoản trước khi gỡ đường cũ.

## Câu hỏi còn mở

1. Bao nhiêu học viên hiện tại không dùng Gmail (cần phát mật khẩu)?
2. Học viên hay mở link từ Zalo/Messenger không? Google chặn đăng nhập trong trình duyệt nhúng; phase 3 có hướng dẫn "mở bằng Chrome/Safari" và đường mật khẩu.
