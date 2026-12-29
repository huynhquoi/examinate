# Phase 2: trang Tổng quan

**Priority:** P2 · **Status:** Xong (chưa deploy) · Phụ thuộc phase 1 · Liên quan: [plan](./plan.md), `src/routes/admin/overview.tsx`, `src/features/teacher/overview/`

## Bố cục

```
Tổng quan                        [Tất cả lớp ▾] [7 ngày qua ▾]
[Học viên] [Lớp học] [Đề thi] [Bài thi đã nộp]
[Thao tác nhanh: Nhập đề thi · Nhập từ vựng · Tạo lớp học · Tạo giáo viên]
[Hoạt động học tập      ~60%] [Cần xử lý        ~40%]
[Năng lực theo Part     ~40%] [Bài nộp gần đây  ~60%]
```

≥1280: 4 thẻ một hàng, 2 cột nội dung. 768–1279: 2 thẻ một hàng, nội dung xếp dọc. Dưới 768: thẻ 2 cột, còn lại xếp dọc, không bảng ngang.

## Yêu cầu

- Bộ lọc nằm trên URL (`?class=&days=30`), giá trị sai về mặc định.
- Thẻ số liệu: cả thẻ là link, có icon, mũi tên, dòng phụ: đã xếp lớp / chưa xếp lớp; có học viên / chưa có; đang hiển thị / đang ẩn; trong N ngày. Thẻ Bài thi mang bộ lọc sang `/admin/practice`.
- Thao tác nhanh: hai mục đầu mở trang nhập, hai mục sau mở thẳng hộp thoại có sẵn (`ClassNameDialog`, `TeacherCreateDialog`).
- Cần xử lý: icon, mô tả, số, mũi tên. Tài khoản thiếu hồ sơ và đề cần kiểm tra dùng màu cảnh báo; hai mục còn lại trung tính. Nhóm hết việc thì ẩn; hết cả thì một dòng "Không còn việc nào cần xử lý".
- Biểu đồ recharts cao 260px, có chú giải và bảng số cho trình đọc màn hình; nạp động để không nặng thêm lần mở đầu.
- Bài nộp gần đây: 5 dòng, chữ cái đầu tên, loại bài, tên đề, kết quả, ngày giờ; "Xem tất cả" mở tới 20.
- Mỗi khối tự có trạng thái đang tải, trống, lỗi; một khối lỗi không che khối khác. Đổi bộ lọc thì giữ số cũ, làm mờ nhẹ.

## File

- Sửa: `src/routes/admin/overview.tsx`, `overview-counts.tsx`, `overview-recent.tsx`, `overview-todo.tsx`, `use-admin-overview.ts`, `src/index.css` (token 4 loại hoạt động, sáng và tối), `src/components/page-header.tsx`
- Tạo trong `src/features/teacher/overview/`: `overview-filters.tsx`, `overview-quick-actions.tsx`, `overview-activity.tsx`, `overview-activity-chart.tsx`, `overview-parts.tsx`, `overview-card.tsx`, `use-learning-activity.ts`

## Todo

- [x] Đọc skill `dataviz`, kiểm tra tương phản và mù màu của 4 màu, sáng và tối (đạt)
- [x] Khung, bộ lọc, thẻ số liệu, thao tác nhanh
- [x] Biểu đồ, Cần xử lý, năng lực theo Part, bài nộp
- [x] `verify:student-bundle` xanh (recharts và TanStack Query không lọt sang học viên)
- [x] Chụp 375 / 768 / 1280, sáng và tối; bàn phím đi hết trang

## Rủi ro

Ba truy vấn trên một trang: `admin_overview`, `admin_learning_activity`, `practice_stats_overview` chạy song song, mỗi khối chờ riêng.
