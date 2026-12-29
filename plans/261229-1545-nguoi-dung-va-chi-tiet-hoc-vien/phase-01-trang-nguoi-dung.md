# Đợt A: trang Người dùng

**Priority:** P2 · **Status:** Xong 2026-12-29 · Liên quan: [plan.md](plan.md), migration gốc `20270102090000_admin_overview_and_people.sql`

## Yêu cầu

1. Tab vai trò: Tất cả, Học viên, Giáo viên, Quản trị. Ô chọn trạng thái riêng, kết hợp được với tab, lớp và tìm kiếm.
2. Bốn ô số bấm được: Học viên, Chưa xếp lớp, Chưa có tài khoản, Thiếu hồ sơ.
3. Bảng: tên + email một cột (đã có), nhãn vai trò, cột trạng thái, tiêu đề cột đứng yên khi cuộn, 20 người/trang.
4. Thanh hàng loạt chỉ hiện khi đã chọn, cố định ở đáy, chỉ có Xếp lớp và Bỏ chọn.
5. Nút "Tạo người dùng" mở menu Học viên / Giáo viên.

## Thiết kế

### Dữ liệu

Trạng thái của một người là MỘT giá trị, xét theo thứ tự, dùng chung cho cột, bộ lọc và ô số:

| Thứ tự | Trạng thái | Điều kiện |
|---|---|---|
| 1 | Thiếu hồ sơ (`orphan`) | `is_orphan` của `admin_people()` |
| 2 | Bị khoá (`disabled`) | `is_disabled` |
| 3 | Chưa có tài khoản (`no-account`) | `has_account = false` |
| 4 | Đã có tài khoản (`active`) | còn lại |

- Hàm mới `admin_people_list(p_query, p_role, p_status, p_class_id, p_no_class, p_sort, p_limit, p_offset)`, đọc từ `admin_people()`, trả thêm cột `status`. **Tên mới, không thêm tham số vào `admin_people_page`**: PostgREST không chọn được giữa hai bản trùng tên, và web cũ còn gọi bản cũ.
- Người thiếu hồ sơ chỉ hiện ở tab Tất cả, hoặc khi chọn đúng trạng thái đó. Giữ nghĩa hiện tại của `role=student`, để số ở Tổng quan vẫn khớp.
- Hàm mới `admin_people_counts()`: bốn số, cùng nguồn và cùng điều kiện. "Chưa xếp lớp" = học viên không thiếu hồ sơ, chưa có lớp. Không tính theo bộ lọc đang chọn.
- Không phải admin: hai hàm trả rỗng, như `admin_people_page`.

### Giao diện

- `people-schema.ts`: `role` còn admin/teacher/student, thêm `status`. Link cũ `?role=no-account` và `?role=orphan` đổi sang `?status=…` bằng `replace`; đổi luôn link trong `overview-todo.tsx`. `?role=student` và `?class=none` giữ nguyên.
- Bấm ô số = ĐẶT bộ lọc thành đúng ô đó (xoá tìm kiếm và bộ lọc khác), nếu không số trên ô sẽ lệch số hàng. Ô đang chọn có `aria-pressed`; bấm lại thì về Tất cả.
- Tiêu đề đứng yên: khung bảng đang có `overflow-x-auto`, `sticky` không bám theo trang được. Thêm tuỳ chọn cho `data-table.tsx` để khung có chiều cao tối đa và tự cuộn dọc, chỉ bật từ `md`; dưới `md` để trang cuộn bình thường.
- `bulk-action-bar.tsx` dùng chung với trang Đề thi, nên cả hai trang cùng đổi. Giữ `role="status"` luôn có trong DOM (gắn vào mới đọc thì trình đọc màn hình bỏ qua), chỉ phần nhìn thấy mới ẩn/hiện. Giữ chỗ trả focus của `data-focus-fallback` khi thanh biến mất. Chừa khoảng trống cuối trang để không che phân trang, cộng `env(safe-area-inset-bottom)`.
- Menu tạo: Giáo viên → `TeacherCreateDialog` có sẵn. Học viên → hộp thoại mới gồm ô chọn lớp (bắt buộc) và `StudentBulkImport` có sẵn. Đổi lớp bị khoá khi đang tạo. Mật khẩu chỉ hiện một lần: đóng hộp thoại khi đang có kết quả phải hỏi lại, bấm ra ngoài không đóng.
- Chưa có lớp nào: hộp thoại nói rõ và dẫn sang trang Lớp.

## File

**Tạo**
- `supabase/migrations/20270107090000_admin_people_status.sql`
- `supabase/tests/admin-people-status.sql` + script `test:admin-people` (và `:remote`), nối vào `verify:all`
- `src/features/teacher/people/people-count-chips.tsx`, `people-status.ts` (nhãn + màu), `student-create-dialog.tsx`, `create-person-menu.tsx`

**Sửa**
- `src/routes/admin/users.tsx`; `src/features/teacher/people/{people-schema.ts,people-filters.tsx,people-table.tsx,use-people.ts}`
- `src/features/teacher/table/{data-table.tsx,bulk-action-bar.tsx}`; `src/features/teacher/components/student-bulk-import.tsx` (báo ra ngoài khi đang có mật khẩu); `src/features/teacher/overview/overview-todo.tsx`
- `scripts/{verify-table-params,verify-role-matrix}.ts`, `supabase/tests/schema-invariants.sql`, `CLAUDE.md` §4, `docs/deployment.md`

## Todo

- [x] Migration + test SQL: từng trạng thái, thứ tự ưu tiên, vai trò × trạng thái, số trên ô = số hàng, số khớp `admin_overview()`
- [x] Test quyền: giáo viên, học viên, admin bị khoá, `anon`
- [x] Schema URL + chuyển link cũ, `verify:table-params`
- [x] Ô số, tab, ô trạng thái, bảng
- [x] Tiêu đề đứng yên + thanh đáy, kiểm lại trang Đề thi
- [x] Menu tạo + hộp thoại học viên
- [x] Trình duyệt 375/768/1440, sáng/tối, chỉ dùng bàn phím; chọn rồi bỏ chọn không mất focus
- [x] `CLAUDE.md`, `docs/deployment.md`; `tsc -b`, eslint, `verify:all`

## Ghi chú sau khi làm

1. Bấm ra ngoài hộp thoại "Tạo học viên": chỉ đóng khi không có chữ nào sẽ mất; còn chữ chưa thêm thì hỏi xác nhận. Khác chữ "bấm ra ngoài không đóng" trong kế hoạch gốc.
2. Bấm ô số trong 300 ms sau khi gõ ô tìm kiếm: chữ đang gõ vẫn được áp sau đó, ô mất `aria-pressed`. Đã biết, rất hiếm, chưa xử lý.
3. Thẻ số lớn ở trang Người dùng và Tổng quan có icon theo yêu cầu người dùng. Ngoài kế hoạch gốc.

## Rủi ro

| Rủi ro | Cách chặn |
|---|---|
| Mất mật khẩu vừa tạo khi đóng hộp thoại | Hỏi lại trước khi đóng; kiểm cả phím Esc |
| Đổi thanh hàng loạt làm hỏng trang Đề thi | Kiểm hai trang trong cùng đợt |
| Khung bảng tự cuộn gây hai thanh cuộn trên điện thoại | Chỉ bật từ `md` |
| Link đã lưu của admin hỏng | Giữ chuyển hướng tham số cũ, có test |
