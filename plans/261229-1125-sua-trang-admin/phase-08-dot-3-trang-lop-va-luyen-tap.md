# Phase 8: Đợt 3, trang lớp và Luyện tập

## Context Links
- [phase 7](./phase-07-dot-3-du-lieu-thong-ke.md) · `src/routes/teacher/classes.tsx`, `class-detail.tsx`, `src/routes/admin/practice-dashboard.tsx`, `src/features/teacher/components/practice-*`

## Overview
- Ưu tiên: P2 · Trạng thái: Pending
- Danh sách lớp dạng bảng, chi tiết lớp có tab, trang Luyện tập có lọc.

## Key Insights
- Trang lớp dùng chung cho admin (`/admin/classes`) và giáo viên (`/classes`): sửa một chỗ, thử cả hai.
- Tải lại nền bị lỗi không được gỡ trang chi tiết lớp: danh sách mật khẩu vừa sinh có thể đang hiện.
- Cùng lý do, đổi tab không được làm mất kết quả nhập hàng loạt.

## Requirements
- Bảng lớp: tên, giáo viên (chỉ admin), sĩ số, hoạt động 7 ngày; đổi tên, chuyển giáo viên, xoá nằm trong menu ⋯. Lớp còn học viên thì nút xoá khoá kèm lý do.
- Chi tiết lớp: tab Học viên / Tiến độ / Thống kê, tab trên URL (`?tab=`).
- Luyện tập: lọc 7/30/90 ngày/tất cả, lớp, Part, ngưỡng lượt.
- Câu hay sai: tỷ lệ kèm số lượt; bấm vào ra phân bố lựa chọn. Part 2 chỉ có A/B/C.

## Architecture
- Khối thống kê là component chung `PracticeStatsPanel({ classId, showClassFilter })`, dùng ở `/admin/practice` và tab Thống kê.
- `use-practice-dashboard.ts` chuyển sang RPC mới. Hook và biểu đồ theo từng đề ở trang sửa đề không đổi.
- Tab Học viên giữ `StudentBulkImport` luôn mount, ẩn bằng CSS khi sang tab khác.
- Ít dữ liệu: ghi "Chưa đủ 10 lượt trả lời", không vẽ biểu đồ rỗng.

## Related Code Files
- Tạo: `src/features/teacher/stats/` (`practice-stats-panel.tsx`, `stats-filters.tsx`, `wrong-rate-table.tsx`, `question-choices-dialog.tsx`, `use-practice-stats-filtered.ts`), `src/features/teacher/classes/` (`classes-table.tsx`, `class-actions-menu.tsx`)
- Sửa: `classes.tsx`, `class-detail.tsx`, `practice-dashboard.tsx`, `use-classes.ts`, `use-practice-dashboard.ts`, `overview-counts.tsx` (link lượt 7 ngày → `/admin/practice?days=7`), `docs/deployment.md`, `CLAUDE.md` (§4, §8: quy tắc `can_manage_class`)
- Xoá: `practice-top-wrong-*` nếu `grep` không còn nơi dùng

## Implementation Steps
1. Bảng lớp và menu ⋯.
2. Tab chi tiết lớp; thử nhập hàng loạt, đổi tab, quay lại: mật khẩu vẫn còn.
3. `PracticeStatsPanel`, bộ lọc trên URL, hộp thoại phân bố.
4. Gắn vào trang admin và tab lớp.
5. Mục deploy: `db push` → Vercel, không có function.
6. Thử bằng admin, giáo viên A, giáo viên B. `verify:all`, review.

## Todo List
- [ ] Bảng lớp
- [ ] Tab lớp
- [ ] Thống kê có lọc
- [ ] Tài liệu, kiểm thử, review

## Success Criteria
- Giáo viên thấy thống kê lớp mình, không thấy bộ lọc lớp khác. Số ở tab lớp khớp trang admin khi lọc cùng lớp.
- Không có thư viện biểu đồ hay TanStack trong bundle học viên.

## Risk Assessment
- Trang lớp phình quá 200 dòng: mỗi tab một file.

## Security Considerations
- Giao diện ẩn nút chỉ để gọn; RPC và RLS mới là lớp chặn.

## Next Steps
- Đợt 4 thêm tab Bài giao.
