---
title: "Lịch học và điểm danh của lớp"
description: "Ba đợt: lịch cố định theo số buổi và lịch tháng; điểm danh kèm popup; mục Thời gian học tập trong báo cáo."
status: in-progress
priority: P2
effort: L
branch: feat/lich-hoc-cua-lop
tags: [feature, teacher, admin, frontend, database]
blockedBy: [261230-1217-bao-cao-hoc-tap]
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-30
---

# Lịch học và điểm danh của lớp

Nguồn: [thiết kế đã duyệt](../reports/brainstorm-261230-1447-lich-hoc-va-diem-danh.md).
`blockedBy` chỉ chặn đợt 3 (sửa hàm số liệu báo cáo của PR #23). Đợt 1 và 2 làm được ngay từ `main`.

## Phases

| Phase | Name | Cỡ | Nhánh | Phụ thuộc | Status |
|---|---|---|---|---|---|
| 1 | [Lịch cố định, buổi học và lịch tháng](phase-01-lich-co-dinh-va-buoi-hoc.md) | L | `feat/lich-hoc-cua-lop` | — | xong (đã merge PR #24, chưa deploy remote) |
| 2 | [Điểm danh và popup](phase-02-diem-danh-va-popup.md) | M | `feat/diem-danh-lop` | 1 | xong (đã merge PR #25, chưa deploy remote) |
| 3 | [Thời gian học tập trong báo cáo](phase-03-thoi-gian-hoc-tap-trong-bao-cao.md) | S | `feat/bao-cao-thoi-gian-hoc-tap` | 2, PR #23 đã merge | code xong, đã review (chưa deploy) |

Làm tuần tự, mỗi đợt một nhánh và một PR.

## Quy tắc đếm buổi

Giáo viên nhập ngày bắt đầu, số buổi dự kiến N (thường 36–40) và các thứ trong tuần. Server tính ra mọi buổi và ngày kết thúc dự kiến.

| Việc | Ảnh hưởng tới N buổi |
|---|---|
| Dời buổi | Vẫn tính là một buổi. Ngày kết thúc chỉ đổi nếu buổi dời thành buổi muộn nhất, hoặc trước đó là buổi muộn nhất |
| Huỷ buổi | Không tính. Thêm một buổi bù ở cuối theo lịch cố định, ngày kết thúc lùi lại |
| Thêm buổi | Tính vào N. Bỏ buổi tương lai cuối cùng còn nguyên, ngày kết thúc sớm lên. Không còn buổi nào để bỏ thì N tăng 1 |
| Đổi lịch hoặc đổi N | Chỉ thay buổi tương lai còn nguyên. Buổi đã qua, đã dời, đã huỷ, thêm tay, đã điểm danh giữ nguyên |

## Quy tắc chung

- **Chỉ để theo dõi:** không đụng `assignments`, `notifications`, cách tính hoàn thành hay việc kết thúc lớp.
- **Bảng mới RLS deny-all**, client chỉ gọi RPC. Mọi RPC kiểm `app_role() in ('admin','teacher')`, `can_manage_class()` và
  hàng có thật trong thân hàm; sai quyền và không tồn tại trả cùng lỗi `42501`. Dữ liệu sai trả `22023` kèm mã.
- **Một nguồn tính buổi:** hàm SQL nội bộ dùng cho cả xem trước lẫn lưu. Web không tự tính ngày kết thúc.
- **Giờ Việt Nam:** client gửi `date` và `time` riêng, server ghép bằng `Asia/Saigon`. Không dựa vào múi giờ của máy.
- **Khoá hàng lớp** (`for update`) ở đầu mọi RPC ghi, để hai tab không sinh buổi trùng.
- **Lý do nghỉ là thông tin riêng:** không vào log, thông báo lỗi hay dữ liệu trả cho học viên.
- `features/attendance` dùng React state, không import `features/teacher` hay TanStack Query (`verify:student-bundle`).
- Không thêm thư viện lịch. File dưới 200 dòng. Comment tiếng Anh một dòng.
- `/admin/classes` và `/classes` dùng chung component: kiểm cả hai, màn 375 px, sáng và tối, chỉ dùng bàn phím.

## Không làm

- Đi trễ, nghỉ có phép, học phí, link phòng học, đồng bộ Google Calendar, nhắc học viên, học viên xem lịch.
- Hai buổi cố định trong cùng một thứ (dùng "Thêm buổi"), pg_cron, danh sách ngày lễ, khôi phục buổi đã huỷ (thêm lại buổi).

## Đo thành công

- Lịch T3, T5, T7 lúc 19h, 36 buổi: đúng 36 buổi, đúng thứ, đúng giờ Việt Nam; ngày kết thúc là ngày của buổi thứ 36.
- Đổi lịch, dời, huỷ, thêm không đổi buổi đã qua và luôn khớp bảng quy tắc ở trên.
- Popup hiện đúng giờ cho giáo viên của lớp, không hiện cho admin hay học viên; "Để sau" thì 10 phút sau hiện lại.
- Giáo viên lớp khác và học viên gọi thẳng RPC đều bị chặn (test SQL và `verify:role-matrix`).
- Báo cáo đã chốt trước đợt 3 vẫn mở và in như cũ. Test bài giao và thông báo hiện có vẫn xanh.

## Deploy

Chủ dự án làm: `db push` rồi Vercel, theo mục mới trong `docs/deployment.md`. Mỗi đợt phải chạy được với web cũ trong lúc chờ Vercel.
