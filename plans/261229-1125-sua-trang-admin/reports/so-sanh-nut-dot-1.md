# So sánh nút và thao tác: đợt 1 sửa trang admin

Bên cũ lấy từ `HEAD`, bên mới từ cây làm việc của `feat/sua-trang-admin-dot-1` (đối chiếu bằng đọc code, không bấm thử).

**Kết luận: không mất thao tác nào.** Có vài thay đổi về chỗ đặt, và mất số đếm trên hai chip lọc (xem cuối).

## Trang Học viên cũ (`/admin/students`, đã gộp vào Người dùng)

| Nút / thao tác cũ | Bây giờ ở đâu |
|---|---|
| Mở trang Học viên | `/admin/students` tự chuyển sang `/admin/users?role=student` |
| Chip "Tất cả (N)" | Người dùng → chip "Học viên" (không còn số trên chip) |
| Chip "Chưa xếp lớp (N)" | Người dùng → ô chọn lớp "Chưa xếp lớp"; Tổng quan có dòng việc cần làm kèm số |
| Bấm tên → chi tiết học viên | Giữ nguyên (cột Họ tên) |
| ⋯ → Cấp tài khoản / Tài khoản | Người dùng → ⋯ (cùng hộp thoại) |
| ⋯ → Sửa, chuyển lớp | Người dùng → ⋯ (cùng hộp thoại) |
| ⋯ → Xoá | Người dùng → ⋯ (cùng câu xác nhận) |
| Cột Họ tên, Mã HV, Lớp, Email | Đủ; email nằm dưới họ tên |
| Xem toàn bộ danh sách một lượt | Phân trang 50 dòng |

## Trang Người dùng cũ (`/admin/users`)

| Nút / thao tác cũ | Bây giờ ở đâu |
|---|---|
| Tạo giáo viên | Giữ nguyên |
| Ô tìm "Tên hoặc email" + nút "Tìm" | Tìm tự động khi gõ (không còn nút), tìm thêm theo mã HV |
| Chip Tất cả, Giáo viên, Học viên, Quản trị, Thiếu hồ sơ | Giữ đủ, thêm "Chưa có tài khoản" |
| Phân trang | Giữ |
| ⋯ → Chuyển thành học viên / giáo viên | Giữ |
| ⋯ → Tạo mật khẩu mới (giáo viên) | Giữ |
| ⋯ → Tạo mật khẩu mới (học viên) | ⋯ → "Tài khoản" → tick "Tạo mật khẩu mới" → Lưu |
| ⋯ → Vô hiệu hoá / Bật lại | Giữ |
| ⋯ → Xoá tài khoản (thiếu hồ sơ) | Giữ cho tài khoản không có hàng học viên. Tài khoản thiếu hồ sơ nhưng còn hàng học viên nay hiện menu học viên (Tài khoản, Sửa, Xoá) thay cho "Xoá tài khoản"; nút cũ ở trường hợp này luôn bị server từ chối (409 `not_orphan`) |
| Hàng Quản trị | Vẫn không có thao tác |

## Trang Lớp học (`/admin/classes`, `/admin/classes/:classId`)

| Nút / thao tác | Trạng thái |
|---|---|
| Tạo lớp, mở lớp, Đổi tên, Xoá, Chuyển giáo viên | Không đổi |
| Trang lớp: Thêm học viên (dán danh sách) | Không đổi |
| Trang lớp: ⋯ Cấp tài khoản / Tài khoản, Sửa, chuyển lớp, Xoá | Không đổi |

## Thao tác mới

- Tick nhiều học viên → "Xếp lớp" (tối đa một trang, 50 em; được cả em chưa có tài khoản).
- Sắp xếp theo Họ tên, Ngày tạo; bộ lọc, trang, sắp xếp nằm trên URL.
- Trang Tổng quan: bốn ô số, việc cần làm, bài nộp gần đây.

## Không còn

- Số đếm trên chip "Tất cả" và "Chưa xếp lớp" (chỉ là thông tin hiển thị). Tổng số học viên và số em chưa xếp lớp xem ở Tổng quan.
