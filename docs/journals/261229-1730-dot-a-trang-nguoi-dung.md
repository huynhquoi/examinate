# Đợt A: trang Người dùng

Ngày 2026-12-29. Kế hoạch: `plans/261229-1545-nguoi-dung-va-chi-tiet-hoc-vien/phase-01-trang-nguoi-dung.md`. Nhánh `feat/nguoi-dung-chi-tiet-hoc-vien`, đã commit ở nhánh, chưa merge, chưa deploy. Migration `20270107090000_admin_people_status.sql`.

## Đã làm
- Trạng thái tách khỏi vai trò. Mỗi người có đúng một trạng thái, xét theo thứ tự: Thiếu hồ sơ, Bị khoá, Chưa có tài khoản, Đã có tài khoản. Cột, bộ lọc và ô số dùng chung một quy tắc.
- Đếm và lọc nằm ở DB: `admin_people_list(...)` và `admin_people_counts()`. Ô số không tính ở frontend, nên số trên ô và số hàng khớp nhau theo cùng điều kiện.
- Giữ nguyên `admin_people_page` cho frontend cũ. Hàm mới đặt tên khác vì PostgREST không chọn được giữa hai bản trùng tên.
- Bấm ô số là đặt bộ lọc đúng ô đó, xoá tìm kiếm và bộ lọc khác. Bấm lại thì về Tất cả.
- Thanh hàng loạt chỉ còn Xếp lớp và Bỏ chọn, cố định ở đáy. Thanh này dùng chung với trang Đề thi.
- Menu "Tạo người dùng" mở hộp thoại Giáo viên có sẵn, hoặc hộp thoại Học viên mới có chọn lớp.
- Icon cho các thẻ số lớn ở Người dùng và Tổng quan: thêm theo yêu cầu, ngoài kế hoạch gốc.

## Quyết định
- Thiếu hồ sơ thắng Bị khoá. Người vừa thiếu hồ sơ vừa bị khoá hiện ở "Thiếu hồ sơ", không hiện ở "Bị khoá".
- Link cũ `?role=orphan` và `?role=no-account` được chuyển sang `?status=` bằng tham số thay thế. `?role=student` giữ nguyên để số ở Tổng quan không lệch.

## Lỗi và cách sửa
- **Tester: `listKey` khai báo trong Props nhưng không được destructure** (`people-table.tsx`). `tsc -b` báo TS18004, `verify:student-bundle` đỏ. Sửa bằng cách tách `listKey` khỏi `...table`. Bộ test 16:43 chạy trước lỗi này nên không bắt được. Lỗi này cũng sẽ làm `npm run build` đỏ.
- **Review M1: bảng giữ vị trí cuộn khi đổi trang.** Từ `md` khung bảng tự cuộn, `keepPreviousData` khiến `scrollTop` 540 giữ nguyên sang trang 2, người dùng bỏ sót các hàng đầu. Sửa: đặt `scrollTop = 0` khi trang, bộ lọc hoặc sắp xếp đổi, không đặt lại khi chỉ refetch.
- **Review M2: test SQL so số chip với `admin_people_list(..., 200, 0)`.** Hàm kẹp `limit` ở 200, nên khi DB vượt 200 người test sẽ đỏ giả và làm `verify:all:remote` dừng. Sửa: so với `max(total)` từ `limit 1`. Sau sửa, 260 học viên chèn thêm, 37/37 PASS.
- Sửa thêm các minor: đổi lớp xoá kết quả của lớp cũ, sửa smoke trong `docs/deployment.md` (tạo học viên không bao giờ hiện mật khẩu), tách comment hai dòng.

## Bài học
- Chạy lại typecheck và build sau lần sửa cuối, không dựa vào lần chạy trước. Lỗi `listKey` nằm đúng ở lần sửa sau cùng.
- Test không được gắn vào số trang cố định. Đếm tổng phải so với `total`, không so với số hàng trả về.
- Với bảng có `keepPreviousData`, trạng thái cuộn là state riêng. Phải reset khi đổi trang, không để trình duyệt tự giữ.

## Kiểm tra
- Tester: typecheck, eslint, `test:admin-people` 30/30, `test:schema` 37/37, `verify:table-params`, `verify:role-matrix`, `verify:breadcrumbs`, `verify:student-bundle` đều xanh. Scale 500 học viên khớp ở cả bốn ô.
- Review sau sửa: 9.5/10, 0 critical, 0 major. Reviewer mở trình duyệt headless 320/375/768/1440 với request Supabase giả lập, không xem sáng/tối.
- Script trình duyệt riêng chạy trên DB local: 1440 và 375 ở cả sáng lẫn tối, 768 ở sáng, không lỗi.
- Bộ kiểm tra đầy đủ: 84 lượt chạy, 0 lỗi.

## Còn lại
- Hiệu năng đo trên DB local (`admin_people_list` ~1,1 ms, `admin_people_counts` ~0,7 ms), chưa đo trên prod.
- Đợt B: chi tiết học viên (`/admin/students/:studentId`).
- Deploy: `db push` rồi Vercel, theo mục "Người dùng" trong `docs/deployment.md`.
