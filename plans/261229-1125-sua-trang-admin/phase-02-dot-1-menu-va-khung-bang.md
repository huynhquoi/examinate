# Phase 2: Đợt 1, menu nhóm và khung bảng

## Context Links
- [plan.md](./plan.md) · `src/components/app-shell/`, `src/routes/staff/admin-shell.tsx`, `src/components/` (`numeric-pagination`, `filter-chip`, `dialog-frame`, `tab-bar`)

## Overview
- Ưu tiên: P2 · Trạng thái: Pending (code xong local, chưa commit, chưa deploy)
- Menu admin chia nhóm và bộ mảnh ghép bảng dùng lại cho mọi trang quản lý.

## Key Insights
- `src/components/app-shell` dùng chung với học viên: không import `features/teacher` hay `@tanstack`.
- `NavLink` chưa có `end`: mục `/admin` sẽ sáng ở mọi trang con nếu không thêm.
- Chưa có checkbox/select của shadcn. Dùng `<input type="checkbox">` và `<select>` gốc, không thêm thư viện.

## Requirements
- Nhóm: Tổng quan · Nội dung (Đề thi, Sổ từ) · Người học (Người dùng, Lớp học) · Phân tích (Luyện tập) · Hệ thống (Quy đổi điểm, Công cụ). "Xem trang học sinh" giữ ở cuối.
- Menu học viên và giáo viên không đổi hình.
- Tìm, lọc, sắp xếp, trang nằm trên URL; F5 và Back giữ nguyên. Đổi bộ lọc thì về trang 1 và bỏ chọn.

## Architecture
- `AppShellNavItem` thêm `group?: string` (tiêu đề hiện khi khác mục trước) và `end?: boolean`. Khi menu thu gọn, tiêu đề chỉ còn đường kẻ.
- `useTableParams(schema)`: đọc/ghi `useSearchParams`; giá trị lạ → mặc định; ô tìm trễ 300 ms và ghi bằng `replace`, còn lọc/trang ghi bằng `push`.
- `useRowSelection(ids)`: tập id đã chọn, chỉ trong trang hiện tại, tự bỏ id không còn hiện.
- `DataTable`: nhận `columns`, `rows`, `rowKey`, `sort`, `selection`, trạng thái tải/lỗi/rỗng. Tiêu đề sắp xếp là `button` có `aria-sort`. Không tự gọi dữ liệu.
- `TableToolbar`: ô tìm, chỗ đặt bộ lọc. `BulkActionBar`: hiện khi có dòng được chọn.

## Related Code Files
- Tạo: `src/features/teacher/table/` gồm `data-table.tsx`, `table-toolbar.tsx`, `bulk-action-bar.tsx`, `use-table-params.ts`, `table-params.ts` (phần thuần, test được), `use-row-selection.ts`; `scripts/verify-table-params.ts`
- Sửa: file định nghĩa `AppShellNavItem` và chỗ dựng menu trong `src/components/app-shell/`, `src/routes/staff/admin-shell.tsx`, `src/routes/admin/admin-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`, `package.json`
- Xoá: không

## Implementation Steps
1. Thêm `group`, `end` vào app-shell; mục không có `group` dựng y như cũ.
2. Xếp lại `NAV`; đổi nhãn thành "Quy đổi điểm" ở menu, breadcrumb và `verify-breadcrumbs.ts`. Mục Tổng quan thêm ở phase 3 cùng lúc với trang.
3. Viết `table-params.ts` và `verify:table-params`: đọc giá trị lạ, đổi lọc về trang 1, giữ tham số không thuộc bảng.
4. Viết các component, mỗi file dưới 200 dòng.
5. `npm run build`, `verify:student-bundle`, `verify:breadcrumbs`.

## Todo List
- [x] Menu nhóm (`app-shell-nav.tsx`: `group`, `end`; `admin-shell.tsx` xếp nhóm)
- [x] Trạng thái trên URL (`table-params.ts`, `use-table-params.ts`, `use-row-selection.ts`)
- [x] DataTable, toolbar, thanh hàng loạt (`src/features/teacher/table/`, mỗi file dưới 200 dòng)
- [x] Verify script (`verify-table-params.ts` trong `verify:all`; `verify-breadcrumbs.ts` có kiểm "Quy đổi điểm")

## Success Criteria
- Menu học viên không khác trước ở cả màn rộng, thu gọn và điện thoại: mục không có `group` đi đúng nhánh cũ, nhưng chưa có ảnh chụp so sánh. Chỉ đối chiếu bằng code.
- Bảng dùng được bằng bàn phím: reviewer đạt (walk2). Ở 375px: `/admin/users` đạt; `/admin` đạt sau `grid-cols-1` (phase 3, reviewer lượt 3).

## Ghi chú build (2026-12-29, chưa commit)
- Mục "Tổng quan" đã vào menu ngay ở phase 2 (phase nói thêm ở phase 3). Route thật nằm ở phase 3.
- `useRowSelection` nhận thêm khoá reset: đổi lọc, sắp xếp, trang thì bỏ chọn (sửa M1 của reviewer).
- Thanh hàng loạt luôn mount, nút ẩn vẫn chiếm một dòng ở 375px. Reviewer ghi L8, chấp nhận, chưa sửa.

## Risk Assessment
- Khung bảng phình thành thư viện: chỉ thêm tính năng khi có trang thật dùng tới.

## Security Considerations
- Không đưa email vào URL ngoài chữ admin tự gõ ở ô tìm. Quyền vẫn do server quyết.

## Next Steps
- Phase 3, 5, 6, 8, 10 dùng khung này.
