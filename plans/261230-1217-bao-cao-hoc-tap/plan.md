---
title: "Báo cáo học tập in từ trình duyệt"
description: "Hai đợt: ngày của lớp và điểm đầu vào; số liệu, nháp, chốt và bản in 4 trang."
status: in-progress
priority: P2
effort: L
branch: feat/bao-cao-hoc-tap
tags: [feature, teacher, admin, frontend, database]
blockedBy: [261229-2146-quan-ly-lop-hoc-va-thong-bao]
blocks: [261230-1451-lich-hoc-va-diem-danh]
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-30
---

# Báo cáo học tập in từ trình duyệt

Nguồn: [thiết kế đã duyệt](../reports/brainstorm-261230-1210-bao-cao-hoc-tap.md), từ [spec](../../docs/learning-report-requirements.md).
`blockedBy` chỉ là thứ tự deploy: bốn đợt trang lớp đã merge nhưng chưa lên prod. Code không bị chặn.

## Phases

| Phase | Name | Cỡ | Nhánh | Phụ thuộc | Status |
|---|---|---|---|---|---|
| 1 | [Ngày của lớp và điểm đầu vào](phase-01-ngay-lop-va-diem-dau-vao.md) | S | `feat/ngay-lop-va-diem-dau-vao` | — | đã merge 2026-12-30 (PR #22), chưa deploy |
| 2 | [Số liệu, nháp, chốt và bản in](phase-02-so-lieu-nhap-chot-va-ban-in.md) | L | `feat/bao-cao-hoc-tap` | 1 | build, test và review xong; đang ở PR, chưa merge, chưa deploy |

Làm tuần tự, mỗi đợt một nhánh và một PR. Đợt 1 tự dùng được, không cần đợi đợt 2.

## Còn mở (phải xong trước khi đóng plan)

| Việc | Owner | Xong khi |
|---|---|---|
| ~~In một lần từ ứng dụng Safari~~ | — | Đã đóng, KHÔNG làm: chủ dự án bỏ yêu cầu này 2026-12-30. Mới thử engine WebKit |
| ~~`verify:all` trên đúng bản sẽ commit, review lại~~ | — | Đã xong 2026-12-30: 98/98, review lại sau lần sửa cuối |
| ~~Form không tải lại hồ sơ khi `report_class_changed`~~ | — | Đã sửa trong `use-reports.ts`, có ca kiểm ở kịch bản trình duyệt |
| Commit, PR, merge, `db push` rồi Vercel | Chủ dự án | Theo `docs/deployment.md`, mục báo cáo học tập |

## Quy tắc chung

- **KHÔNG lưu file PDF** ở DB hay bucket. Chỉ lưu nhận xét và số liệu lúc chốt, dạng chữ và số.
- **Cổng quyền:** mọi RPC kiểm `app_role() in ('admin','teacher')` và `can_view_student()` trong thân hàm. Admin truyền
  id không tồn tại vẫn qua `can_view_student`, nên hàm ghi phải kiểm hàng có thật. Sai quyền và không tồn tại trả cùng lỗi `42501`.
- **Một nguồn số liệu:** một hàm SQL tính cho cả xem trước lẫn lúc chốt. Web không tự tính lại số nào.
- **Trạng thái bài giao** lấy từ `assignment_outcome()`, không viết lại quy tắc hoàn thành.
- **Ngày** tính theo `Asia/Saigon`. Kỳ là `[đầu ngày from, đầu ngày to + 1)`.
- `create or replace` chỉ thêm khoá jsonb, để web cũ còn chạy giữa `db push` và deploy Vercel.
- TanStack Query và code báo cáo chỉ ở khu quản lý. File dưới 200 dòng. Comment tiếng Anh một dòng.
- `/admin/*` và `/classes`, `/students` dùng chung component: kiểm cả hai, cả màn 390 px và chế độ tối.

## Không làm

- Lưu PDF, ZIP cả lớp, gửi email, học viên xem báo cáo trong app, phụ lục, nhiều loại báo cáo, AI gợi ý, tag câu hỏi.
- Tổng thời gian học, mã lớp, ô loại bài giao khỏi báo cáo, so sánh từng Part đầu và cuối khoá.
- Ngày kết thúc dự kiến tự đóng lớp hay khoá việc giao bài.

## Đo thành công

- Chốt xong, em làm thêm bài hoặc đổi tên thì bản đã chốt không đổi một số hay chữ nào.
- Giáo viên lớp khác gọi thẳng RPC hoặc đổi id trên URL đều bị chặn (test SQL và `verify:role-matrix`).
- Bản PDF in thật: tiếng Việt đúng, không cắt ngang hàng bảng, không mất nội dung.
