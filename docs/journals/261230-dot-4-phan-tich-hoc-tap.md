# Đợt 4: Phân tích học tập lớp

Ngày 2026-12-30. Kế hoạch: `plans/261229-2146-quan-ly-lop-hoc-va-thong-bao/phase-04-phan-tich-hoc-tap.md`.
Trạng thái: đã xong code, test và review (9/10, SEALED). Nhánh `feat/phan-tich-hoc-tap`, chưa commit, chưa PR, chưa deploy.

## Đã làm

- Tab Thống kê đổi tên thành Phân tích học tập, có bộ chọn Tất cả lượt / Lần đầu / Gần nhất. Bộ chọn chỉ hiện khi đã chọn một lớp.
- Xu hướng điểm theo tuần hoặc tháng (Tổng, Nghe, Đọc). Mỗi em góp một điểm trung bình cho mỗi mốc.
- Ma trận học viên × Part, bấm ô để xem chi tiết.
- Câu cần chữa bài: đáp án, giải thích, đoạn văn, audio, transcript và danh sách em sai. Đây là cổng thứ năm đọc đáp án, qua `class-question-detail`.

## Quyết định

- Lần đầu và Gần nhất tính theo từng em × từng câu, trong khoảng thời gian đang chọn. Tính theo lượt sẽ làm mất dữ liệu khi một em vừa làm full test vừa luyện Part của cùng đề.
- Số lượt nộp và xu hướng điểm không theo chế độ. Giao diện ghi rõ điều đó.
- Thêm tham số RPC thì drop chữ ký cũ rồi tạo lại có default, để web cũ vẫn gọi được và không có hai bản trùng tên.

## Bài học

Review lượt đầu chấm 8/10 với ba Medium. Cả ba đều do đổi đơn vị đếm mà không đổi theo các chỗ đi kèm:

- Ngưỡng mặc định 10 "lượt" giữ nguyên khi chuyển sang đếm theo em. Ở Lần đầu/Gần nhất mỗi em chỉ có một câu trả lời cho mỗi câu, nên số đếm không bao giờ vượt số em. Lớp 8 em, cả 8 em sai câu 101: bảng "Câu hỏi cần chữa bài" trống, và câu thông báo khuyên "chọn khoảng thời gian dài hơn" là vô ích. Test SQL dùng `p_min_answered = 1` nên không bắt được.
- Sheet chi tiết câu chia hai cột theo `lg:grid-cols-2`, tức theo viewport chứ không theo bề rộng sheet. Ở màn 1024px mỗi cột còn khoảng 210px. Con số này tính từ CSS, chưa ai nhìn thấy trên trình duyệt.
- `docs/deployment.md` viết "thiếu migration thì cả tab báo lỗi". Thực tế `p_mode` luôn được gửi, nên hỏng cả trang Tổng quan admin, tab Tổng quan lớp và `/admin/practice`.

Bài học cho lần sau: đổi đơn vị đếm thì rà lại ngưỡng, nhãn và câu thông báo. Với tham số mới trên RPC, hỏi trước "web nào gửi nó lúc nào" rồi mới viết thứ tự deploy.

Đã sửa khi review lại: ngưỡng mặc định 3 em khi có chế độ (chọn được 1), nhãn "học viên trả lời", chỉ gửi `p_mode` khi có chế độ, prop `stacked` cho sheet, và sáu finding nhỏ khác. Lần review lại còn góp ý nhỏ, hai cái đã sửa: tấm chi tiết câu ghi "học viên" thay "lượt" ở Lần đầu/Gần nhất (N2), và deployment.md nói thêm về cột "Học viên sai" (N1).

## Kiểm

- Suite local 97/97 trên code cuối. `test:class-analytics` 67/67, `test:schema` 37/37, `tsc -b` sạch.
- Đo hiệu năng trên Docker local, 60 em, 360 000 đáp án, một đề, 40 lần gọi: trung bình 129 ms, max 264 ms (`practice_wrong_rate`, latest). Reviewer đo riêng trong transaction rollback: 2–75 ms. Chưa đo trên dữ liệu gần prod.
- Kịch bản trình duyệt của tác giả: 45 kiểm tra đạt. Reviewer không mở trình duyệt, nên người ngoài tác giả chưa xem sheet ở 1024–1440px.
- Một lần `verify:vocab-books-fn` timeout 30 s khi chờ edge runtime local trong full suite. Lỗi này đã gặp từ đợt 2. Ba lần chạy riêng và lần full suite kế tiếp đều đạt. Nguyên nhân chưa tìm ra. Đợt này không sửa gì ở sổ từ.

## Còn lại

- Commit, PR, merge, deploy theo mục Deploy của plan.md (chưa làm). Thứ tự: `db push`, function `class-question-detail`, rồi Vercel. Nếu Vercel lên trước migration, cột "Học viên sai" ở tab lớp hiện `undefined / undefined`.
- Các khoảng trống test ưu tiên cao của tester (từ chối GV ngoài lớp, loại GV khỏi số liệu, câu Part 2 không có D, ký media) đã có test. Chưa có test riêng: `since` hợp lệ làm hẹp kết quả ở `class-question-detail`, lớp đã kết thúc và GV bị vô hiệu ở function đó, trần số dòng của `practice_wrong_rate`, ranh giới tháng theo giờ VN.
- Chưa có ai xác nhận ngưỡng 3 em ở Lần đầu/Gần nhất là đúng cho lớp thật. Reviewer để câu này ngỏ.
- Đo hiệu năng trên dữ liệu gần prod (nhiều đề, `work_mem` thật) trước khi phát hành.
