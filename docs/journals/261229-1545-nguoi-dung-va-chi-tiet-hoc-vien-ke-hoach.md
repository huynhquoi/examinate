# Trang Người dùng và chi tiết học viên: kế hoạch 3 đợt

**Date**: 2026-12-29
**Severity**: Trung bình
**Component**: Trang Người dùng (`/admin/users`), chi tiết học viên (`/students/:id`, `/admin/students/:id`), nhật ký ôn từ (`vocab_review_events`)
**Status**: Chờ. Chưa viết dòng code nào; kế hoạch Tổng quan `261229-1514` phải vào `main` trước

## Việc đã chốt
- Phạm vi: tất cả trừ Drawer. Không xuất Excel, không lưu trữ, không mời hàng loạt, không giao bài cho riêng một em.
- Hàng loạt chỉ có Xếp lớp và Bỏ chọn.
- Chia 3 đợt: A (trang Người dùng, độc lập), B (chi tiết học viên, 6 tab), C (từ vựng, lịch 12 tuần, ghi chú). B trước C.
- Tạo người dùng qua menu Học viên / Giáo viên.
- Ghi chú học viên: admin và giáo viên của lớp hiện tại đọc được; mỗi người tự sửa, xoá của mình.
- Mức chấm Again/Hard/Good/Easy lưu từ đợt C. Dữ liệu cũ để NULL, không dựng lại.
- `CLAUDE.md` §4: Luyện tập chỉ đếm số việc ở trang giáo viên, không hiện kết quả.

## Lý do các lựa chọn chính
- Trạng thái là MỘT giá trị xét theo thứ tự: thiếu hồ sơ, bị khoá, chưa có tài khoản, đã có tài khoản. Cột, bộ lọc và bốn ô số dùng chung một nguồn nên khớp nhau.
- Hàm mới `admin_people_list` thay vì thêm tham số vào `admin_people_page`: PostgREST không chọn được giữa hai bản trùng tên, và web cũ còn gọi bản cũ.
- Mỗi tab một RPC, không một RPC gộp: một lỗi không kéo cả trang.
- Bài giao không bọc `student_assignments()`, vì hàm đó giấu đề đã ẩn và bài xong quá 7 ngày.
- Nhãn câu sai không dùng `student_wrong_questions`, vì hàm đó trộn Luyện tập vào.

## Sai lầm khi lập kế hoạch (đã sửa)
Bản nháp ghi câu bỏ trống "tính là sai" trong nhãn câu sai. Khi đọc schema, thấy câu bỏ trống không có hàng nào trong `practice_answers`, nên không thể tính là một lần làm. Hệ quả: số lần sai không cộng khớp với % đúng theo Part, vì mẫu số ở `practice_exam_part_stats` có tính câu bỏ trống. Sửa: nhãn chỉ lấy từ `practice_answers`, giao diện ghi "chỉ tính câu đã trả lời", và test đối chiếu với `practice_exam_part_stats`.

Bài học: trước khi viết truy vấn thống kê, phải đối chiếu mẫu số với hàm đã có ở trang khác. Lệch mẫu số không báo lỗi, chỉ làm hai con số không khớp.

## Kiểm soát quyền (đã đưa vào kế hoạch)
- Mọi RPC mới cho `authenticated` tự gọi `is_admin()` hoặc `can_view_student()` trong hàm, `security definer`, `search_path = ''`.
- Hàm đang chỉ dành cho `service_role` (`vocab_stats`, `student_home_progress`) được bọc, không cấp quyền trực tiếp.
- Test: giáo viên lớp khác, học viên, tài khoản bị khoá, `anon` đều bị chặn.

## Việc kế tiếp
- Chờ `261229-1514` vào `main`. Hai kế hoạch cùng sửa `page-header.tsx`, `bulk-action-bar.tsx`, `CLAUDE.md`, `schema-invariants.sql`, `verify-role-matrix.ts`.
- Đợt A: migration `20270107090000_admin_people_status.sql`.
- Đợt B: migration `20270108090000_student_detail.sql`.
- Đợt C: migration `20270109090000_student_vocab_calendar_notes.sql`. Deploy theo thứ tự `db push` trước, function `vocab` sau.
- Người phụ trách và ngày hoàn thành chưa được ghi trong kế hoạch; cần chủ dự án đặt.
- Nhánh `feat/toi-uu-ui-admin` còn phần Tổng quan chưa commit; phải chốt trước khi viết code.
