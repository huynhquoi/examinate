# Đợt B: chi tiết học viên

Ngày 2026-12-29. Kế hoạch: `plans/261229-1545-nguoi-dung-va-chi-tiet-hoc-vien/phase-02-chi-tiet-hoc-vien.md`. Nhánh `feat/nguoi-dung-chi-tiet-hoc-vien`. Migration `20270108090000_student_detail.sql`. Trạng thái: code và kiểm thử xong, chưa deploy.

## Đã làm
- Bốn hàm DB mới: `student_profile_header`, `student_overview`, `student_question_labels`, `student_assignment_list`. Hàm nào cũng gọi `can_view_student()` ngay dòng đầu, không có quyền thì lỗi `42501`.
- Năm tab trong URL `?tab=`: Tổng quan, Luyện tập, Nghe điền từ, Bài giao, Hồ sơ. Tab Từ vựng chưa hiện, để đợt C thêm vào đúng chỗ, không giao tab trống.
- Câu hay sai có nhãn, "Sai lặp lại" xếp đầu. Chỉ tính từ lượt Thi thử đã nộp; Luyện tập không lọt vào điểm, % hay nhãn.
- Nút "Giao bài cho lớp" mở hộp thoại có sẵn, kèm dòng số học viên sẽ nhận bài. Em chưa có lớp thì nút tắt và có lý do nhìn thấy được.

## Quyết định
- Bài giao không bọc `student_assignments()`, vì hàm đó giấu đề đã ẩn và bài xong quá 7 ngày. Viết truy vấn riêng trên `assignment_outcome()` + `assignment_status()`. Đề đang ẩn vẫn hiện, ghi "Đang ẩn".
- Tab Hồ sơ hiện email học viên cho người xem được em đó. Ghi chú trong phase file nói có chủ đích.
- Không gỡ tab Hồ sơ khỏi trang khi đang giữ mật khẩu vừa cấp, chỉ ẩn đi.

## Lỗi và cách sửa
- Review lần 1 (9 mục): link "Học viên" ở trang chi tiết lượt mất `?tab=`, quay lại thành Tổng quan thay vì Luyện tập. Đã sửa ở `teacher-practice-attempt.tsx` và `teacher-dictation-attempt.tsx`.
- Lỗi Postgres tiếng Anh hiện nguyên văn khi `studentId` không phải uuid. Đã đổi thành `BAD_LINK`.
- Kiểm thử lộ ba lỗ hổng: mutant M5 (bỏ `last_at` khỏi ORDER BY phân trang), M13 (bỏ `dictation_attempts` khỏi hoạt động cuối) và M15 (bỏ trần 100 dòng nhãn) lọt qua test ban đầu, nghĩa là test chưa thật sự khoá hành vi. Đã bổ sung test, giờ cả ba đều bị bắt.
- Câu "DB mới chạy với frontend cũ" ban đầu chỉ kiểm bằng đọc mã, và cổng bằng chứng đã chặn lại. Sau đó build bản frontend trước đợt B, mở bằng trình duyệt thật trên DB mới: 12/12 kiểm đạt với cả admin lẫn giáo viên.

## Bài học
- Mutation test trước khi tin test. Test xanh chỉ chứng minh code chạy đúng với fixture, chưa chứng minh fixture đủ sức bắt lỗi. Fixture không có dòng dictation nào thì một nguồn hoạt động cuối bị bỏ mất vẫn xanh.
- Test phân trang không được chỉ dùng một cặp offset/limit. Nối mọi trang phải bằng đúng danh sách đầy đủ, không trùng.
- Khi chưa chạy được thứ mình cần kiểm, ghi rõ "chưa chứng minh", đừng gọi là đã đạt.

## Kiểm tra
- `test:student-detail`: 90 kỳ vọng SQL đạt (báo cáo kiểm thử ghi 86, đó là số trước khi thêm test sau sửa cuối).
- Trình duyệt: 133 kiểm đạt ở 375/768/1440, sáng và tối. F5 từng tab, chặn lần lượt từng hàm DB mà trang vẫn đứng, một RPC lỗi không kéo cả trang.
- Review lần 2: 9/10, không lỗi nặng. Gợi ý duy nhất (tab Bài giao hiện "Lớp chưa có bài giao" thoáng qua khi F5) đã sửa bằng `noClass`, chưa được review lại.

## Còn lại
- Chưa có test cho `p_student_id` null và cho học viên đang bị khoá tự gọi hàm (học viên thường, giáo viên bị khoá và tài khoản không có profile thì đã có test, đều bị chặn).
- Ngưỡng 20 câu "Chưa đủ dữ liệu" nằm ở UI (`MIN_ANSWERED` trong `stats-schema.ts`), chưa có test tự động. Ô "Tỷ lệ đúng" cộng toàn bộ Part.
- Deploy theo `docs/deployment.md`: `db push` rồi Vercel, không đổi Edge Function nào.
