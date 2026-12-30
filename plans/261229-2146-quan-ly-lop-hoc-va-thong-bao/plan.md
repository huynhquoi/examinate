---
title: "Quản lý lớp học và thông báo trong app"
description: "Bốn đợt: danh sách lớp, Tổng quan và Học viên; Tiến độ và Bài giao; thông báo; phân tích học tập."
status: in-progress
priority: P2
effort: XL
branch: feat/phan-tich-hoc-tap
tags: [feature, teacher, admin, student, frontend, database]
blockedBy: [261229-1545-nguoi-dung-va-chi-tiet-hoc-vien]
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-29
---

# Quản lý lớp học và thông báo trong app

Nguồn: [biên bản thiết kế đã duyệt](../reports/brainstorm-261229-2146-quan-ly-lop-hoc-va-thong-bao.md).
`blockedBy` chỉ là thứ tự deploy: các đợt trang `/admin` đã merge nhưng chưa lên prod. Code không bị chặn.

## Phases

| Phase | Name | Cỡ | Phụ thuộc | Status |
|---|---|---|---|---|
| 1 | [Danh sách lớp, Tổng quan, Học viên](phase-01-danh-sach-lop-tong-quan-hoc-vien.md) | L | — | completed (chưa deploy) |
| 2 | [Tiến độ, Bài giao](phase-02-tien-do-bai-giao.md) | L | 1 | merged PR #19 (2026-12-30), chưa deploy |
| 3 | [Thông báo](phase-03-thong-bao.md) | L | 2 (trang kết quả bài giao) | merged PR #20 (2026-12-30), chưa deploy |
| 4 | [Phân tích học tập](phase-04-phan-tich-hoc-tap.md) | L | 1 | code xong trên nhánh feat/phan-tich-hoc-tap, review lại 9/10; chưa commit/PR, chưa deploy |

**Trạng thái đợt 1:** code xong, test và review xong (review SEALED 9/10). Đã merge (PR #18), chưa deploy.
**Trạng thái đợt 2:** merged PR #19 (b8d7959), chưa deploy.
**Trạng thái đợt 3:** merged PR #20 (1cca3a3), chưa deploy.
**Trạng thái đợt 4:** code xong trên nhánh feat/phan-tich-hoc-tap; chưa commit, chưa PR, chưa merge, chưa deploy. Suite local 97/97; review lần 1 8/10, mọi finding đã sửa; review lại 9/10, không còn lỗi chặn. Việc còn lại: commit, PR.

Làm tuần tự, mỗi đợt một nhánh và một PR: cả bốn cùng sửa trang chi tiết lớp, `use-classes.ts` và test phân quyền.

## Quy tắc chung

- **Cổng quyền:** RPC theo lớp gọi `can_manage_class()`, theo học viên gọi `can_view_student()`, trong thân hàm. Admin
  truyền id không tồn tại vẫn qua cổng, nên hàm ghi phải kiểm lớp có thật. Không viết lại điều kiện quyền ở chỗ khác.
- **Một định nghĩa "hoạt động":** lần học gần nhất của `class_progress`, trong 7 ngày. Ô số và danh sách mở ra dùng chung.
- **Trạng thái bài giao luôn tính lại** bằng `assignment_outcome` + `assignment_status`, không lưu.
- **Đổi kiểu trả về của RPC** = drop rồi tạo lại, cấp lại quyền trong cùng migration. Chỉ thêm cột, không đổi tên hay
  xoá, để web cũ còn chạy giữa lúc `db push` và deploy Vercel.
- TanStack Query chỉ ở khu quản lý. Chuông nằm trong khung học viên nên dùng React state.
- Excel: nạp động `exceljs`, chỉ xuất danh sách học viên và kết quả. Không bao giờ xuất nội dung đề hay sổ từ.
- Dùng component và màu sẵn có. File dưới 200 dòng. Comment tiếng Anh một dòng.
- Trang `/admin/classes/*` dùng chung component với `/classes/*`; mỗi đợt kiểm cả hai, và cả màn hẹp 390 px.

## Không làm

- Giao bài cho nhóm trong lớp; danh sách chữa bài; nút nhắc tay; push ra ngoài app; mẫu tin Zalo.
- Trạng thái "Đang làm"; giao bài nghe điền từ; giới hạn số lần làm; ghi chú kèm bài giao.
- Tab Cài đặt lớp (thay bằng nút bánh răng); đổi ngưỡng 7 ngày; sửa bảng quy đổi điểm.

## Đo thành công

- Mỗi số ở "Cần xử lý" bằng đúng số dòng của danh sách mở ra.
- Bấm thông báo vào đúng đề, đúng Part hoặc đúng sổ từ; không tự bấm giờ bài 120 phút.
- Giáo viên A không đọc được số liệu, câu hỏi hay thông báo của lớp giáo viên B (test SQL và `verify:role-matrix`).
- Chạy job thông báo hai lần liền không sinh dòng trùng.
- `typecheck`, `lint`, `verify:all` xanh, gồm `verify:student-bundle`.

## Deploy

Sau khi các đợt `/admin` đang chờ đã lên prod. Mỗi đợt: `db push` → function (nếu có) → Vercel. Mỗi đợt thêm một mục
vào `docs/deployment.md`. Migration dự kiến: `20270110090000`, `20270111090000`, `20270112090000`, `20270113090000`.
