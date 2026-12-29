---
title: "Sửa lại trang admin theo 4 đợt"
description: "Khung menu và Tổng quan, quản lý đề và sổ từ, thống kê có lọc, giao bài có hạn cho lớp."
status: in-progress
priority: P2
effort: XL
branch: feat/sua-trang-admin-dot-3
tags: [feature, admin, database, backend, frontend]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-29
---

# Sửa lại trang admin theo 4 đợt

## Overview

Thiết kế đã duyệt 2026-12-29: [brainstorm](../reports/brainstorm-261229-1125-sua-trang-admin.md). Sửa tại chỗ, không dựng cây thư mục mới.
Mỗi đợt là một nhánh, một PR, một lần deploy và dùng được ngay.

## Phases

| Phase | Name | Cỡ | Phụ thuộc | Status |
|-------|------|----|-----------|--------|
| 1 | [Đợt 1: dữ liệu Tổng quan và Người dùng](./phase-01-dot-1-du-lieu-tong-quan-nguoi-dung.md) | M | — | Xong, đã commit local (nhánh dot-1), chưa push, chưa deploy |
| 2 | [Đợt 1: menu nhóm và khung bảng](./phase-02-dot-1-menu-va-khung-bang.md) | M | — | Xong, đã commit local (nhánh dot-1), chưa push, chưa deploy |
| 3 | [Đợt 1: trang Tổng quan và Người dùng](./phase-03-dot-1-trang-tong-quan-nguoi-dung.md) | L | 1, 2 | Xong, đã commit local (nhánh dot-1), chưa push, chưa deploy |
| 4 | [Đợt 2: dữ liệu đề và sổ từ](./phase-04-dot-2-du-lieu-de-va-so-tu.md) | L | 3 | Xong, đã commit local, chưa deploy (lệch: chưa drop RPC cũ) |
| 5 | [Đợt 2: danh sách đề và nhập đề](./phase-05-dot-2-danh-sach-de-va-nhap-de.md) | M | 4 | Xong, đã commit local, chưa deploy |
| 6 | [Đợt 2: trang chi tiết sổ từ](./phase-06-dot-2-chi-tiet-so-tu.md) | M | 4 | Xong, đã commit local, chưa deploy |
| 7 | [Đợt 3: dữ liệu thống kê theo lớp](./phase-07-dot-3-du-lieu-thong-ke.md) | L | 3 | Xong (2026-12-29), đã commit local, chưa deploy |
| 8 | [Đợt 3: trang lớp và Luyện tập](./phase-08-dot-3-trang-lop-va-luyen-tap.md) | L | 7 | Xong (2026-12-29), đã commit local, chưa deploy |
| 9 | [Đợt 4: dữ liệu giao bài](./phase-09-dot-4-du-lieu-giao-bai.md) | L | 8 | Pending |
| 10 | [Đợt 4: màn giao bài và trang chủ học viên](./phase-10-dot-4-man-giao-bai.md) | L | 9 | Pending |

Song song được: `1 ∥ 2`, `5 ∥ 6` (không chung file). Làm đợt 2 trước đợt 3 để thứ tự migration đơn giản.

## Tiến độ (2026-12-29)

- Đợt 1 (phase 1-3): xong, commit local nhánh `feat/sua-trang-admin-dot-1`, chưa push, chưa deploy.
- Đợt 2 (phase 4-6): xong, commit local nhánh `feat/sua-trang-admin-dot-2`, chưa push, chưa deploy. `verify:all` 79/79 exit 0; reviewer SEALED 9/10 ([reviewer](../reports/reviewer-261229-dot-2-de-thi-so-tu.md)).
- Lệch có chủ đích (phase 4): `admin_list_users`, `admin_list_students` CHƯA drop, dời sang đợt sau. Trước khi drop, đợt 4 thay `practice_dashboard_overview` (đang gọi từ `use-practice-dashboard.ts`).
- Đợt 3 (phase 7-8): xong trên nhánh `feat/sua-trang-admin-dot-3`, đã commit local, chưa push, chưa deploy. Migration `20270104090000`. `npm run verify:all` 80/80 pass (lint, build, 78 lệnh verify); `test:class-stats` 52/52; reviewer 9/10, 0 critical. Trình duyệt 38/38.
- Lệch nhỏ (đợt 3): `practice_wrong_rate` chuyển sang plpgsql để có chốt quyền riêng. Review bắt lỗi trả 0 hàng thay vì 42501 khi `p_part` không khớp câu nào, đã sửa, không lộ dữ liệu. Chi phí: không đáng kể, không đổi phạm vi.
- Đo hiệu năng (đợt 3): 540.122 câu trả lời, mọi RPC dưới 120 ms, không thêm index.
- Nghi ngờ flake: `verify:dictation-segments` fail một lần trong lượt song song, pass khi chạy riêng. Nghi đếm hàng toàn cục đụng suite dictation khác. Chưa chứng minh, chưa sửa.
- Đợt 4 chưa làm. Plan đang làm, chưa xong.
- Chờ chủ dự án: deploy đợt 1, 2 và 3 trên máy cá nhân (đợt 3: `db push` migration `20270104090000` rồi Vercel, không có Edge Function); sổ ghi chú và sổ dùng chung lên trước hoặc cùng đợt 1.
- Hai điểm mức thấp để lại: thanh chọn hàng loạt trống hơi cao ở 375px; đóng hộp thoại Xếp lớp thì focus về đầu trang ([reviewer](../reports/reviewer-261229-1125-sua-trang-admin-dot-1.md)).

## Quyết định đã chốt

1. Đề giữ một cờ `is_disabled`. "Cần kiểm tra" do server tính, chỉ nhắc. "Ẩn sau khi nhập" ghi trong transaction tạo đề.
2. Thống kê và giao đề chỉ tính Thi thử. Luyện tập không vào.
3. Giao đề hoặc sổ từ. Đề xong khi có MỘT lượt nộp sau lúc giao, phủ đủ Part. Sổ xong khi học đủ N từ mới sau lúc giao, hoặc hết sổ.
4. Quá hạn vẫn làm được. Trạng thái Đúng hạn / Trễ / Chưa làm luôn tính lại, không lưu.
5. Người phải làm = học viên đang ở lớp lúc xem. Chỉ sửa được hạn; đổi nội dung thì xoá và giao lại.
6. Đề/sổ ẩn: bài giao ghi "Đang ẩn", không tính trễ. Xoá đề/sổ đang giao bị chặn, báo tên lớp.
7. Không cho sửa headword trong sổ từ, vì tiến độ học viên nối theo chữ.
8. Bảng điểm đổi tên "Quy đổi điểm". `/admin/students` chuyển hướng; trang chi tiết học viên giữ nguyên.

Người làm plan chọn: số liệu mới bỏ lượt của giáo viên/admin tự làm; tỷ lệ sai = sai / đã trả lời, câu bỏ qua đếm riêng.

Không làm: xuất Excel, mã/link vào lớp, nhật ký thao tác, thư viện media, phiên bản đề, nhập nhiều đề, ngân hàng câu hỏi, AI.

## Dependencies

- Sổ ghi chú và sổ từ dùng chung đã merge nhưng chưa ghi nhận deploy → deploy chúng trước hoặc cùng đợt 1.
- Migration đợt 2 là `20270103090000` (sau nó là đợt 3). Mỗi đợt deploy theo thứ tự: `db push` → Edge Functions → Vercel. RPC cũ chỉ xoá ở migration của đợt SAU, để giao diện cũ không gãy giữa chừng.

## Đo thành công

- Từ Tổng quan tới một đề, học viên hoặc lớp bất kỳ: tối đa 3 lần bấm. Xếp 30 học viên vào lớp trong một thao tác.
- Nhập đề có tick ẩn: học viên không thấy ở bất kỳ thời điểm nào.
- Giáo viên A không đọc, không giao được bài cho lớp của giáo viên B (`verify:role-matrix` và test SQL).
- `verify:all` xanh sau mỗi đợt.

## Việc chủ dự án làm trên máy cá nhân

Sau mỗi đợt: chạy mục tương ứng trong `docs/deployment.md`, rồi `npm run verify:all:remote` và smoke prod.
