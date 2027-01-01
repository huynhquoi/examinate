# Học phí theo lớp và theo học viên

Ngày: 2027-01-01. Trạng thái: người dùng đã duyệt thiết kế. Chưa viết code.

## Bài toán

Giáo viên và admin cần đặt học phí cho lớp, điều chỉnh cho từng học viên, ghi tiền đã đóng, và xem thu nhập của một lớp cũng như mọi lớp. App hiện chưa có gì về tiền. `students.class_id` chỉ giữ lớp hiện tại, nên khoản thu phải tự gắn với lớp.

## Quyết định đã chốt

| Vấn đề | Chốt |
|---|---|
| Cách thu | Trọn khoá, mỗi lớp một mức |
| Theo học viên | Mức riêng (giảm, miễn) + ghi từng lần đóng |
| Quyền | Giáo viên: lớp mình, cả xem và nhập. Admin: mọi lớp |
| Thống kê | Tổng từng lớp, thực thu theo tháng, danh sách còn nợ, xuất Excel |
| Cách lưu | Tính khi đọc (cách A) |
| Rời hoặc chuyển lớp | Tiền đã đóng ở lại lớp cũ, phần chưa đóng không còn là nợ |
| Ghi nhầm | Huỷ kèm lý do rồi ghi lại, không sửa hay xoá |
| Hoàn tiền | Có, trừ vào tháng hoàn |
| `CLAUDE.md` | Giữ "Không thương mại hoá", ghi rõ: app chỉ ghi sổ học phí của lớp, không bán quyền dùng app, không thu tiền qua app |

## Các cách đã xem

- **A. Tính khi đọc (chọn):** lưu mức của lớp, mức riêng, từng lần đóng/hoàn. Em mới vào lớp tự có học phí, không phải sửa `manage-users`. Cần quy tắc rõ cho em rời lớp (đã chốt ở trên).
- **B. Mỗi em một khoản nợ:** số nợ cố định, nhưng phải sinh dòng ở mọi đường vào lớp và xử lý dòng cũ khi đổi mức.
- **C. Sổ kế toán đủ:** chặt nhất, quá mức cần thiết.

## Dữ liệu

- **Mức của lớp:** số nguyên VND. NULL = chưa đặt, 0 = miễn phí.
- **Mức riêng:** một dòng mỗi (lớp, học viên), có số tiền và lý do. Đổi mức của lớp không đụng mức riêng.
- **Khoản đóng/hoàn:** lớp, học viên, tên học viên lúc ghi, loại (đóng | hoàn), số tiền > 0, ngày, hình thức (tiền mặt | chuyển khoản), ghi chú, người ghi, lúc ghi; khi huỷ thì thêm người huỷ, lúc huỷ, lý do.

RLS deny-all, client chỉ gọi RPC. Dữ liệu một lớp qua `can_manage_class()`. Tổng nhiều lớp phải lọc từng lớp bằng cùng cổng đó.

## Cách tính

- Đã đóng ròng của một em ở một lớp = đóng − hoàn, bỏ dòng đã huỷ.
- Phải thu = tổng (mức riêng, không có thì mức của lớp) của em đang ở lớp.
- Đã thu = tổng ròng của lớp, gồm em đã rời lớp.
- Còn nợ = tổng `max(0, phải đóng − đã đóng ròng)` từng em đang ở lớp.
- Phải thu có thể khác Đã thu + Còn nợ, vì có em đã rời lớp và em đóng thừa. Màn hình phải ghi rõ hai phần đó.
- Tháng tính theo ngày đóng hoặc ngày hoàn, không theo lúc ghi.

## Màn hình

- **Tab "Học phí" trong lớp:** các con số tổng, bảng từng em, ghi đóng, hoàn tiền, đặt mức riêng, lịch sử.
- **Trang "Học phí" chung:** tổng, biểu đồ thực thu theo tháng, bảng từng lớp, danh sách còn nợ, xuất Excel (dùng `export-workbook.ts`). Admin lọc được theo giáo viên.

## Cần để ý

- Bấm đúp hoặc gửi lại không được ghi hai lần.
- Hoàn không vượt số đã đóng ròng. Huỷ một lần đóng cũng không được làm số ròng âm. Hai thao tác cùng lúc phải khoá hàng.
- Lớp đã có khoản đóng thì không xoá được, cần câu báo lỗi rõ. Xoá học viên thì khoản thu còn lại với tên lúc ghi.
- Lớp đã kết thúc vẫn ghi đóng và hoàn được.
- Học viên không thấy học phí; không đưa vào báo cáo học tập, thông báo, log hay payload học viên.
- Học phí nằm trong phần quản lý, không được lọt vào bundle học viên.
- Bản quyền: app gắn trực tiếp với lớp có thu tiền thì lập luận "phi thương mại" ở `CLAUDE.md` §12 yếu đi. Người dùng đã được báo.

## Ngoài phạm vi

Thu theo tháng hoặc buổi, hạn đóng, chia đợt, in biên lai, nhắc nợ tự động, thanh toán online, lương giáo viên.

## Đo thành công

- Đổi mức của lớp: em không có mức riêng đổi theo, em có mức riêng giữ nguyên.
- Chuyển một em đã đóng sang lớp khác: Đã thu của lớp cũ không đổi, nợ của em ở lớp cũ biến mất.
- Tổng các lớp trên trang chung bằng tổng từng tab lớp.
- Giáo viên gọi RPC với lớp của người khác thì bị từ chối; học viên gọi RPC nào cũng bị từ chối.

## Phụ thuộc

- PR #14 đến #27 theo ghi nhận chưa deploy. Migration mới phải đứng sau `20270118090000`.

## Câu hỏi còn mở

Không có câu nào chặn việc lập kế hoạch.
