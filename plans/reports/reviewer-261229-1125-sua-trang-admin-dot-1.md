# Review đợt 1 sửa trang admin (phase 1-3), lượt 2

Kết luận: REWORK. M1, L1-L3, L5-L7 đã sửa đúng; còn một lỗi thật ở AC7 (một dòng là xong). Không có critical/high.

## Cách kiểm lượt này
Đọc code; typecheck + eslint (features/teacher, routes) sạch; xem ảnh chụp và script walk2.mts của coordinator. Không chạy script DB.
Log của tester sau bản sửa: test:admin-overview và verify:student-bundle exit 0.

## Còn mở

### Medium
M2. `/admin` tràn ngang ở 375px. `src/routes/admin/overview.tsx:18`.
`grid ... lg:grid-cols-2` không khai cột dưới breakpoint lg: cột `auto` nở theo min-content của dòng `truncate` trong "Bài nộp gần đây". Cả hai khối bị cắt bên phải (ảnh scratchpad `o-m.png`: mất viền phải, mũi tên, chữ "đúng").
walk2 báo đạt vì đo `documentElement.scrollWidth`, còn phần cuộn là `<main>` (`app-shell-layout.tsx:72`, overflow-y-auto), nên phép đo này không bao giờ bắt được.
Sửa: thêm `grid-cols-1` vào grid. Kiểm lại bằng `main.scrollWidth <= main.clientWidth`.

### Low (không chặn)
L8. `table/bulk-action-bar.tsx`: ở 375px, nút `invisible` vẫn chiếm một dòng, khi chưa chọn là một khung trống cao (ảnh `u-m.png`). Có thể chấp nhận vì đổi lại bảng không nhảy.

## Đã xác nhận sửa
- M1: bỏ hẳn lựa chọn khi scope đổi.
- L1: trigger khoá khi đang xoá, cả trang lớp và trang Người dùng.
- L2: đếm đề theo `created_by`; SQL test có đề của admin khác.
- L3: staleTime 0.
- L4: chấp nhận hoãn. Ô 7 ngày ghi rõ trang đích là mọi thời gian; link `?days=7` đã nằm trong phase-08.
- L5: 409 `partial_move`, mutation invalidate ở onSettled. Không có test tự động cho race này.
- L6: giữ hàng đã tải khi refetch lỗi.
- L7: thanh luôn mount.
- Cắt `q` theo code point ở cả đọc và ghi: đúng.

## Tiêu chí
AC1-AC6 đạt. AC1: bốn số có danh sách tương ứng khớp điều kiện; ô lượt nộp 7 ngày chờ bộ lọc ở đợt 3 theo phase-08.
AC7: phần bàn phím đạt (walk2); phần 375px đạt ở /admin/users, không đạt ở /admin.

## Câu hỏi còn mở
- verify:manage-users, verify:role-matrix: reviewer không chạy; xem báo cáo của tester.

## Lượt 3: SEALED

Thay đổi từ lượt 2: chỉ `src/routes/admin/overview.tsx` (thêm `grid-cols-1`). M2 đã hết.

Tự đo bằng Chrome trên stack local (script scratchpad `rv375/m.mts`, dùng một admin tạm, đã xoá):
- `/admin` ở 320, 375, 768, 1023, 1024, 1280: `main.scrollWidth == main.clientWidth`, không phần tử nào vượt mép. Tên rất dài ở 375px vẫn vậy.
- Đối chứng: bỏ `grid-cols-1` trên DOM thì `main` rộng 2476/375, tức phép đo bắt được lỗi.
- `/admin/users` (mọi, teacher, orphan, no-account) ở 320, 375: không tràn.
- Bàn phím: sắp xếp, chọn tất cả, thanh thao tác, hộp thoại (focus vào trong, Esc đóng), tick hàng, menu hàng (mũi tên, Esc trả focus): đạt.

Ghi chú từ lượt chạy tsc/build/eslint/verify sau bản sửa là của coordinator; các script verify:all còn lại chạy trước thay đổi một dòng này.

### Còn lại, không chặn
- L8 (khung trống ở 375px khi chưa chọn): giữ nguyên.
- L9 (Low): đóng hộp thoại mở ở cấp trang (`routes/admin/users.tsx`, `components/dialog-frame.tsx` không có trigger) thì focus về `body`, Tab kế tiếp quay lên đầu trang. Trang cũ cũng dựng hộp thoại kiểu này (suy từ code, chưa đo trên main). Sửa sau: nhớ phần tử đang focus và trả lại khi đóng (`onCloseAutoFocus`).
