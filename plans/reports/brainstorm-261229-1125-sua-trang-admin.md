# Brainstorm: sửa lại trang admin

Ngày 2026-12-29. Lens: CTO. Trạng thái: **đã duyệt 2026-12-29** (gồm mọi đề xuất), chưa viết code. Kế hoạch: [plan.md](../261229-1125-sua-trang-admin/plan.md).
Nguồn ý kiến: `docs/Lyn-TOEIC-Admin-UI-UX.md` và 2 ảnh mẫu (số liệu trong ảnh chỉ minh hoạ).

## Yêu cầu

Admin dễ dùng hơn khi số đề, học viên, lớp và sổ từ tăng lên. Thêm hai việc hiện chưa có: thống kê có lọc và giao bài cho lớp.

## Người dùng đã chốt

| Vấn đề | Chốt |
|---|---|
| Phạm vi | Khung, quản lý, thống kê luyện tập và giao bài |
| Trạng thái đề | Giữ một cờ Hiện/Ẩn. Nhãn "Cần kiểm tra" do hệ thống tính. Thêm ô "Ẩn sau khi nhập" |
| Loại bài giao | Đề thi (cả đề hoặc một số Part) và sổ từ dùng chung. Không có nghe chép |
| Hoàn thành đề | Nộp một lượt Thi thử phủ đủ Part được giao, sau lúc giao. Luyện tập không tính |
| Quá hạn | Vẫn làm được, ghi nộp trễ. Giáo viên thấy Đúng hạn / Trễ / Chưa làm |
| Bảng điểm | Đổi tên thành "Quy đổi điểm", vào nhóm Hệ thống. Điểm học viên xem trong lớp |
| Cách làm | 4 đợt, sửa tại chỗ, mỗi đợt dùng được ngay |

## Các hướng đã xét

| Hướng | Được | Mất |
|---|---|---|
| **4 đợt, sửa tại chỗ (chọn)** | Dùng sớm, dễ kiểm tra, giữ luật quyền đang chạy | Vài tuần đầu giao diện cũ và mới lẫn nhau |
| Chuyển sang cây thư mục mới ở mục 13 của file ý kiến | Cấu trúc gọn | Đổi nhiều file mà người dùng không thấy gì mới |
| Làm hết rồi phát hành một lần | Đồng nhất ngay | Rủi ro dồn một chỗ, lâu mới dùng được |

## Đợt 1: khung, Tổng quan, Người dùng

- Menu theo nhóm: Tổng quan · Nội dung (Đề thi, Sổ từ) · Người học (Người dùng, Lớp học, Giao bài từ đợt 4) · Phân tích (Luyện tập) · Hệ thống (Quy đổi điểm, Công cụ).
- `AppShellNavItem` thêm tiêu đề nhóm. Menu học viên không đổi.
- `/admin` mở Tổng quan: số đề, học viên, lớp, lượt luyện 7 ngày; danh sách việc cần xử lý; hoạt động gần đây. Mỗi số bấm vào ra danh sách đã lọc.
- Bộ khung bảng dùng chung cho khu quản lý: tìm, lọc, sắp xếp, phân trang, chọn nhiều. Bộ lọc nằm trên URL để F5 và nút Back không mất.
- Gom Học viên vào Người dùng. Link `/admin/students` cũ chuyển hướng, trang chi tiết học viên giữ nguyên.
- Học viên chưa có tài khoản phải vẫn hiện: `admin_list_users()` đang đọc từ `auth.users` nên thiếu nhóm này.
- Chọn nhiều học viên để xếp lớp. Server kiểm quyền từng em, ghi tất cả hoặc không ghi gì.

## Đợt 2: đề thi, sổ từ

- Danh sách đề: lọc theo trạng thái, tag, "Cần kiểm tra"; ẩn/hiện và gắn tag nhiều đề cùng lúc.
- "Cần kiểm tra": thiếu giải thích hoặc thiếu transcript phần Nghe. Tính ở server vì client không được đọc `questions`. Chỉ nhắc, không chặn.
- Nhập đề thành các bước, dùng lại `useExamImport`. Ô "Ẩn sau khi nhập" ghi cờ trong cùng transaction tạo đề, để đề không lộ ra dù chỉ một lúc.
- Sửa câu sai ở `src/routes/admin/import-exam.tsx:129`: đang báo đề mới "CHƯA mở", thực tế đề hiện ngay.
- Trang chi tiết sổ từ: tìm, lọc, sửa từng từ.
- Không cho sửa chữ của từ (headword): tiến độ học viên nối theo chữ này, đổi là mất liên kết. Muốn đổi thì nhập lại Excel.
- Từ sửa tay được đánh dấu. Nhập lại Excel sẽ báo trước từ nào bị ghi đè.

## Đợt 3: lớp học, thống kê

- Danh sách lớp dạng bảng: giáo viên, sĩ số, hoạt động 7 ngày. Xoá lớp vào menu phụ.
- Chi tiết lớp có tab: Học viên, Tiến độ, Thống kê (đợt 4 thêm Bài giao).
- Trang Luyện tập lọc theo thời gian, lớp, Part.
- Câu hay sai xếp theo **tỷ lệ** sai, kèm số lượt làm, ngưỡng mặc định 10 lượt. Hiện đang xếp theo số lần sai, nên câu nhiều người làm luôn đứng đầu.
- Phân tích một câu: số người chọn A/B/C/D và bỏ qua. Part 2 chỉ có A/B/C.
- Chỉ tính Thi thử, đúng luật hiện có là Luyện tập không vào thống kê.
- Giáo viên xem được thống kê lớp mình; quyền kiểm trong RPC bằng quy tắc sẵn có.

## Đợt 4: giao bài

- Bảng mới `assignments`: lớp, loại, đề + Part hoặc sổ + số từ, hạn, người giao, lúc giao. Admin giao cho mọi lớp, giáo viên chỉ lớp mình.
- Không lưu trạng thái hoàn thành. Tính từ lượt làm nên không bị lệch.
- Học viên thấy "Bài được giao" ở trang chủ, bấm là vào thẳng bài.

Đề xuất cho các điểm còn lại, đã duyệt cùng thiết kế:

| Điểm | Đề xuất | Lý do |
|---|---|---|
| Hoàn thành sổ từ | Giao **số từ mới**, ví dụ 50. Xong khi học đủ số đó sau lúc giao, hoặc đã học hết sổ | Giao nguyên sổ hàng nghìn từ có hạn là không thực tế |
| Ai phải làm | Học viên đang ở trong lớp lúc xem | Em chuyển vào sau hạn sẽ hiện "Chưa làm" |
| Sửa bài giao | Chỉ sửa hạn. Đổi nội dung thì xoá rồi giao lại | Tránh đổi đề khi có em đã nộp |
| Đề hoặc sổ bị ẩn | Bài giao ghi "Đang ẩn", không tính trễ. Cờ ẩn vẫn thắng | Giữ một cổng duy nhất |
| Xoá đề hoặc sổ đang được giao | Chặn, báo đang giao cho lớp nào | Tránh mất bài giao âm thầm |

## Không làm

- Xuất đề hoặc sổ từ ra Excel: nội dung hệ thống không được xuất.
- Mã hoặc link vào lớp: tài khoản chỉ được cấp.
- Nhật ký thao tác, thư viện media, phiên bản đề, nhập nhiều đề, ngân hàng câu hỏi, AI: chưa cần.

## Rủi ro

- Lộ dữ liệu: RPC thống kê và "Cần kiểm tra" chỉ trả số đếm hoặc vị trí câu, không trả đáp án. Kiểm role trong hàm.
- Khung menu dùng chung với học viên: giữ `verify:student-bundle` xanh.
- Bài giao có hạn đổi nguyên tắc "không hạn" trong CLAUDE.md: cập nhật §1, §4, §8 cùng đợt 4.
- Đếm từ mới dựa vào `vocab_review_events`. Dữ liệu trước 2026-12-24 chỉ có một mốc mỗi thẻ; không ảnh hưởng vì chỉ đếm sau lúc giao.

## Đo thành công

- Tìm và mở một đề, học viên hoặc lớp bất kỳ từ Tổng quan trong tối đa 3 lần bấm.
- Xếp 30 học viên vào lớp trong một thao tác.
- Nhập đề có tick ẩn: học viên không thấy ở bất kỳ thời điểm nào.
- Giáo viên A không đọc hoặc giao được bài cho lớp của giáo viên B (có verify script).
- Các verify script hiện có vẫn xanh sau mỗi đợt.

## Tiếp theo

Làm theo kế hoạch ở trên. Đợt 1 đến 3 làm lần lượt; đợt 4 cần tab lớp của đợt 3.
