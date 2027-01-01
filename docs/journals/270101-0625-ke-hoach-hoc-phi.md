# Kế hoạch học phí theo lớp và theo học viên

2027-01-01 · [Kế hoạch](../../plans/270101-0625-hoc-phi-lop-va-hoc-vien/plan.md) ·
[Biên bản thiết kế](../../plans/reports/brainstorm-270101-0625-hoc-phi-lop-va-hoc-vien.md)

Chưa viết code. Phiên này chốt thiết kế và chia ba đợt: dữ liệu và RPC; tab "Học phí" trong lớp; trang "Học phí" chung.

## Quyết định

- Học phí trọn khoá, mỗi lớp một mức, từng em có thể có mức riêng. Số nợ tính lúc đọc, không lưu.
- Em rời lớp: tiền đã đóng ở lại lớp cũ, phần chưa đóng không còn là nợ.
- Khoản đóng/hoàn chỉ huỷ kèm lý do, không sửa hay xoá.
- App chỉ ghi sổ, không thu tiền. Học viên không thấy học phí.

## Việc khác trong phiên

Lịch sử migration local thiếu ba bản ghi (`20270116120000`, `20270117090000`, `20270118090000`) dù bảng và hàm đã có.
Đã đối chiếu rồi dùng `migration repair --local`; giờ khớp 67/67. Chưa kiểm production.
