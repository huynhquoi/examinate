# Lịch học và điểm danh của lớp

Ngày: 2026-12-30. Trạng thái: thiết kế đã được duyệt, chưa viết code.

## Yêu cầu

Giáo viên cần theo dõi giờ học của lớp online:

- Đặt lịch cố định mỗi tuần, ví dụ thứ 3, 5, 7 lúc 19h. Đổi được ngày giờ của từng buổi, kèm lý do.
- Đến giờ học, màn hình giáo viên hiện popup có tên học viên để điểm danh. Em nghỉ thì ghi lý do.
- Báo cáo học tập có thêm mục cho biết học viên đi học đủ không, nghỉ buổi nào và vì sao.

Phần này chỉ để theo dõi. **Không liên quan tới bài giao**: không đổi hạn, cách tính hoàn thành hay chuông thông báo.

## Các quyết định

| Điểm | Đã chốt |
|---|---|
| Trạng thái điểm danh | Có mặt hoặc Nghỉ. Không có đi trễ, không tách nghỉ có phép |
| Lý do nghỉ, lý do đổi buổi | Chọn sẵn, có ô ghi thêm |
| Thay đổi từng buổi | Dời, huỷ, thêm buổi |
| Học viên | Không thấy lịch hay điểm danh trong app |
| Độ dài khoá | Giáo viên nhập số buổi dự kiến (thường 36–40), app tính ngày kết thúc dự kiến |
| Giao diện lịch | Lịch tháng trong trang lớp |
| Lưu buổi học | Tạo sẵn từng buổi từ lịch cố định |
| Popup | Đóng được bằng "Để sau", nhắc lại sau 10 phút tới khi hết giờ học |
| Ai thấy popup | Chỉ giáo viên của lớp. Admin vẫn xem, điểm danh và sửa được trong trang lớp |
| Báo cáo | Có mục "Thời gian học tập", in cả lý do nghỉ |

## Các cách đã xem xét

- **A. Tạo sẵn từng buổi (chọn).** Mỗi buổi là một hàng, nên quá khứ tự giữ nguyên và popup, dời buổi, báo cáo đọc cùng một nguồn. Số buổi có hạn nên sinh hết một lần, không cần job định kỳ.
- **B. Tính buổi khi xem.** Ít dữ liệu, nhưng phải giữ mọi phiên bản lịch cũ. Sót một phiên bản là sai số buổi trong quá khứ.
- **C. Tự tạo từng buổi.** Đơn giản nhất, nhưng không có lịch cố định như yêu cầu.

## Thiết kế

**Lịch cố định.** Mỗi lớp có một dòng cho mỗi thứ, gồm giờ bắt đầu và thời lượng. Giờ là giờ Việt Nam. Đổi lịch chỉ thay các buổi tương lai còn nguyên; buổi đã qua, đã dời, đã huỷ, thêm tay hoặc đã điểm danh giữ nguyên.

**Buổi học.** Nhớ ngày giờ gốc và ngày giờ hiện tại. Dời và huỷ bắt buộc có lý do. Buổi huỷ không tính vào số buổi dự kiến nên app thêm một buổi bù ở cuối; buổi thêm thì có tính. Ngày kết thúc dự kiến là ngày của buổi cuối. Lớp đã kết thúc thì không sinh buổi mới.

**Điểm danh.** Mỗi học viên mỗi buổi một hàng, lưu danh sách lớp tại lúc điểm danh. Em chuyển lớp vẫn giữ lịch sử ở lớp cũ. Mặc định Có mặt, nhưng chỉ tính khi giáo viên bấm lưu. Sửa lại được sau đó.

**Popup.** Đồng hồ chạy ở trình duyệt, hiện từ giờ bắt đầu tới hết buổi. Hai lớp trùng giờ thì hiện lần lượt. Buổi đã qua mà chưa lưu nằm trong danh sách "Chưa điểm danh" ở trang lớp.

**Báo cáo.** Trong kỳ báo cáo: số buổi được điểm danh, có mặt, nghỉ, danh sách buổi nghỉ kèm lý do. Buổi huỷ không tính. Buổi chưa điểm danh được ghi riêng, không tính là nghỉ. Báo cáo đã chốt trước đó không có mục này và vẫn phải mở được.

## Rủi ro

- Popup chỉ hiện khi app đang mở. Danh sách "Chưa điểm danh" là lưới đỡ cho trường hợp này.
- Lý do nghỉ là thông tin riêng của học viên và sẽ nằm trong bản in. Ô nhập phải nói rõ điều đó; không ghi lý do vào log hay dữ liệu trả cho học viên.
- Popup không được làm mất nội dung giáo viên đang nhập, ví dụ nhận xét báo cáo.
- Giáo viên cũng dùng màn hình của học viên (luyện tập, xem đề), nên popup phải nằm ở khung chung, không kéo code quản lý hay TanStack Query vào đó.
- Sinh buổi trùng khi hai tab cùng lưu lịch: cần ràng buộc ở DB.

## Chia đợt

1. Lịch cố định, sinh buổi, dời, huỷ, thêm buổi.
2. Điểm danh, danh sách "Chưa điểm danh", popup.
3. Mục "Thời gian học tập" trong báo cáo. Phụ thuộc PR #23, hiện chưa merge.

## Đo thành công

- Lịch T3, T5, T7 lúc 19h sinh đúng thứ và giờ Việt Nam. Đổi lịch không làm thay đổi buổi đã qua.
- Dời hoặc huỷ thiếu lý do bị từ chối ở server.
- Popup hiện đúng giờ cho giáo viên của lớp, không hiện cho admin và học viên. "Để sau" thì 10 phút sau hiện lại.
- Giáo viên lớp khác và học viên gọi thẳng API đều bị chặn.
- Số buổi trong báo cáo khớp dữ liệu điểm danh. Báo cáo đã chốt trước đó vẫn mở và in được.
- Bài giao và thông báo hiện có không đổi.

Kế hoạch: [261230-1451-lich-hoc-va-diem-danh](../261230-1451-lich-hoc-va-diem-danh/plan.md).

## Câu hỏi còn mở

- Danh sách lý do chọn sẵn. Tạm đề xuất cho học viên: ốm, bận việc, lịch thi ở trường, lỗi mạng hoặc thiết bị, không báo, khác. Cho đổi buổi: giáo viên bận, nghỉ lễ, lớp đề nghị đổi, lỗi kỹ thuật, khác.
