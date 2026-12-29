---
title: "Tối ưu trang Tổng quan admin"
description: "Bố cục mới cho Tổng quan: bộ lọc, 4 thẻ số liệu, thao tác nhanh, biểu đồ hoạt động, năng lực theo Part; kèm hai lỗi giao diện còn tồn."
status: completed
priority: P2
effort: L
branch: feat/toi-uu-ui-admin
tags: [feature, admin, frontend, database]
blockedBy: []
blocks: [261229-1545-nguoi-dung-va-chi-tiet-hoc-vien]
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-29
---

# Tối ưu trang Tổng quan admin

Nguồn: đề xuất của chủ dự án 2026-12-29 (văn bản + 2 ảnh mẫu). Tiếp theo [kế hoạch 4 đợt](../261229-1125-sua-trang-admin/plan.md), đã vào `main` qua PR #14.
Trang chỉ chứa tóm tắt và việc cần làm; thống kê sâu ở `/admin/practice`.

## Phases

| Phase | Name | Cỡ | Phụ thuộc | Status |
|-------|------|----|-----------|--------|
| 1 | [Dữ liệu hoạt động](./phase-01-du-lieu-hoat-dong.md) | M | — | Xong (chưa deploy) |
| 2 | [Trang Tổng quan](./phase-02-trang-tong-quan.md) | L | 1 | Xong (chưa deploy) |
| 3 | [Menu, thanh chọn hàng loạt, focus](./phase-03-menu-va-loi-ton.md) | S | — | Xong (chưa deploy) |

`1 ∥ 3` (không chung file).

## Trạng thái (2026-12-29)

- Code xong ở nhánh `feat/toi-uu-ui-admin`, vào `main` qua PR. Chưa deploy.
- Đã kiểm: SQL `admin-learning-activity` 27/27; trình duyệt: bộ lọc, biểu đồ nhóm/chồng, ngưỡng Part, thông báo lỗi.
- Bộ kiểm đầy đủ: 83/83 lane đạt (verify, eslint 0 lỗi, build).
- Review: SEALED 9/10, 0 critical.
- Đã đo: RPC dưới 300 ms, bố cục 375/768/1280 sáng và tối, bàn phím, thanh hàng loạt ở 375 px, màu biểu đồ.

## Quyết định (đã duyệt 2026-12-29)

1. **Tên gọi theo app:** Thi thử (có nộp, có điểm), Luyện tập (kiểm từng nhóm, không điểm), Nghe điền từ, Flashcard. Ảnh mẫu ghi "Luyện tập · Part 5" cho bài Thi thử theo Part; trang ghi "Thi thử · Part 5".
2. **Biểu đồ đếm việc đã hoàn thành theo ngày (giờ Việt Nam):** Thi thử = bài đã nộp; Luyện tập = phiên có ít nhất một nhóm đã Kiểm tra trong ngày; Nghe điền từ = lượt đã nộp; Flashcard = học viên có ôn từ trong ngày (không đếm từng thẻ, vì một em chấm hàng chục thẻ sẽ lấn hết cột khác). Chú thích dưới biểu đồ ghi rõ.
3. **7 ngày: cột nhóm. 30 ngày: cột chồng**, vì 30 × 4 cột cạnh nhau không đọc được.
4. **Bộ lọc lớp và thời gian áp cho:** thẻ Bài thi đã nộp, biểu đồ, năng lực theo Part, bài nộp gần đây (chỉ lọc lớp). Học viên, Lớp học, Đề thi và "Cần xử lý" luôn là toàn hệ thống.
5. **Năng lực theo Part chỉ tính Thi thử.** Dưới 20 câu trả lời: "Chưa đủ dữ liệu", không vẽ thanh. Màu: từ 75% xanh, 50–74% vàng, dưới 50% đỏ; luôn kèm số %.
6. **Màu:** giữ bảng màu hiện tại (đã rất gần mã màu đề xuất). Icon thẻ dùng một màu cam nhạt thay vì bốn màu như ảnh mẫu, đúng ý "ít màu". Chỉ thêm token màu cho 4 loại hoạt động, có bản tối.
7. **"Xem tất cả" ở Bài nộp gần đây mở thêm tại chỗ** (5 → 20). App chưa có trang liệt kê mọi bài nộp, và không dựng thêm trang.
8. **Menu theo ảnh mẫu nhưng giữ "Bài giao":** nhóm "Người học" → "Đào tạo", "Luyện tập" → "Học tập", "Xem trang học sinh" → "Trang học viên". Tiêu đề trang 24px Semibold sửa ở `PageHeader` dùng chung, nên các trang khác (kể cả vài trang học viên) cùng đổi.

## Không làm

Đổi token màu toàn app, trang danh sách bài nộp, cảnh báo học viên yếu, xuất dữ liệu, thống kê mới ở `/admin/practice`.

## Đo thành công

12 mục trong checklist của đề xuất đạt ở 375 / 768 / 1280 px, sáng và tối; `verify:all` xanh; RPC mới dưới 300 ms trên dữ liệu đo; frontend cũ vẫn chạy với DB mới.
Tình trạng: xem mục "Trạng thái". Frontend cũ + DB mới chỉ kiểm bằng đọc code (thân `admin_overview` chỉ thêm khoá `classesWithStudents`), chưa chạy thực tế.

## Deploy

Một migration, không đổi Edge Function: `db push` → Vercel, sau 4 migration của PR #14.
