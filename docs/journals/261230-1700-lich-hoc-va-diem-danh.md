# Đợt 1–3: Lịch học và điểm danh của lớp

Ngày 2026-12-30. Kế hoạch: `plans/261230-1451-lich-hoc-va-diem-danh/plan.md`.
Đợt 1 (lịch học): đã merge PR #24 (ab9eea1), chưa deploy.
Đợt 2 (điểm danh và popup): đã merge PR #25 (328a4aa), chưa deploy.
Đợt 3 (thời gian học tập trong báo cáo): nhánh `feat/bao-cao-thoi-gian-hoc-tap`, code và review xong, chưa deploy.

## Đã làm

Đợt 1:
- Lịch cố định theo thứ, giờ Việt Nam, số buổi dự kiến N. Sinh buổi từ lịch, có lịch tháng ở trang Lớp học.
- Dời, huỷ, thêm buổi và đổi lịch đều đi qua một hàm SQL tính buổi, dùng chung cho xem trước và lưu. Web không tự tính ngày kết thúc.
- Chỉ để theo dõi: không đụng `assignments`, `notifications`, cách tính hoàn thành hay việc kết thúc lớp. Học viên không thấy lịch.

Đợt 2:
- Bảng `class_attendance` (RLS deny-all) và bốn RPC: đọc buổi, lưu cả buổi, bỏ điểm danh, `attendance_due()` cho popup.
- Lý do nghỉ: mã cố định (`sick`, `busy`, `school_exam`, `technical`, `no_notice`, `other`). `other` bắt buộc ghi chú, tối đa 300 ký tự.
- Lưu có kiểm lạc quan qua `expected_marked_at`. Mốc khác bản đã mở thì báo `attendance_changed`, không ghi đè im lặng.
- Popup chỉ hiện cho giáo viên của lớp. Dùng React state và nạp động, vì file nằm trong khung chung với học viên.

Đợt 3:
- Hàm `learning_report_data` thêm khoá `attendance`: số buổi có mặt, nghỉ, chưa điểm danh và từng buổi nghỉ kèm lý do. Lớp không có buổi nào trong kỳ thì khoá là null và ẩn mục.
- Báo cáo có mục "4. Thời gian học tập", Nhận xét thành mục 5. Bản chốt cũ không có khoá này nên giữ nguyên cách đánh số.

## Quyết định

- Điểm danh tách khỏi bài giao. Bài giao là việc học viên phải làm; điểm danh chỉ để giáo viên theo dõi. Gộp chung thì mọi chỗ đếm "xong" phải nhớ lọc.
- Ngày kết thúc chỉ do SQL tính. Hai nơi cùng tính sẽ lệch nhau ở buổi cuối.
- Hồ sơ không lưu ngày vào lớp của từng em. Muốn bỏ một em khỏi buổi thì không lưu hàng cho em đó; không có trạng thái thứ ba.
- Ngưỡng chờ khi đang gõ là 30 giây sau phím cuối, theo spec. Reviewer hỏi có nên chờ tới khi rời ô; chưa đổi.

## Review và kiểm

- Review lượt đầu: 8/10. Critical 0, high 0, medium 2, low 6.
- M1: chạm nền mờ hoặc Esc làm mất cả phiếu đang điền (Radix Dialog mặc định). Đã sửa: chạm ra ngoài không đóng, phiếu đã sửa thì Esc cũng không đóng.
- M2: tab Lịch học không tự tải lại nên buổi đã tới giờ không có nút điểm danh. Đã sửa: tự tải lại mỗi 60 giây khi đang mở.
- Sáu lỗi low đã xử lý, trừ L3 (xem phần còn lại).
- Kiểm: `class-attendance.sql` 82/82; `verify:all` 105/105; kịch bản trình duyệt 42/42.
- Đợt 3: review 8.5/10, 0 critical. Lỗi đáng kể nhất: buổi quên điểm danh từ trước khi em vào lớp vẫn ghi vào báo cáo của em. Đã sửa: chỉ tính từ buổi đầu tiên em có trong điểm danh của lớp. Em chưa có buổi nào thì vẫn ghi mọi buổi chưa điểm danh của kỳ, vì hồ sơ không lưu ngày vào lớp.

## Bài học

- Kịch bản trình duyệt "thử lại sau 30 giây" đã pass vì sai lý do. React dev chạy StrictMode nên effect gọi hai lần; chỉ lần đầu bị chặn, lần sau vẫn tới server. Test phải đếm số lần gọi tới server, không chỉ nhìn giao diện.
- Đã sửa kịch bản thử: chặn mọi lần gọi trong 12 giây đầu, popup hiện lại ở khoảng giây 30,5, khớp `RETRY_MS = 30_000`. Code app không đổi.
- Đồng hồ popup không có test tự động. `verify-attendance-due.ts` chỉ thử hàm thuần; việc khoá khi bận, "Để sau" qua F5 và quay lại tab chỉ kiểm được bằng trình duyệt.

## Còn lại (giới hạn đã biết)

- Form mở lâu: học viên vào lớp sau khi mở form, khi lưu sẽ thành "Không tính" mà không báo. Buổi bị dời lúc form đang mở thì tiêu đề giờ vẫn là giờ cũ. Có nút "Tải lại danh sách", nhưng chưa xử lý hẳn (L3).
- Hai tab lưu đồng thời mới kiểm bằng đọc code, chưa chạy hai phiên thật.
- Cả ba đợt chưa deploy.

## Next steps

- Merge PR đợt 3.
- Deploy theo `docs/deployment.md`: `db push` rồi Vercel liền nhau, tải lại các tab đang mở trước khi chốt báo cáo.
