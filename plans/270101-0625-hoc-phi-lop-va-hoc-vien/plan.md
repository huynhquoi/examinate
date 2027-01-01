---
title: "Học phí theo lớp và theo học viên"
description: "Ba đợt: dữ liệu và RPC; tab Học phí trong lớp; trang Học phí chung kèm xuất Excel."
status: in-progress
priority: P2
effort: L
branch: feat/hoc-phi
tags: [feature, teacher, admin, frontend, database]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2027-01-01
---

# Học phí theo lớp và theo học viên

Nguồn: [thiết kế đã duyệt](../reports/brainstorm-270101-0625-hoc-phi-lop-va-hoc-vien.md).

## Phases

| # | Đợt | Phụ thuộc | Trạng thái |
|---|---|---|---|
| 1 | [Bảng, công thức, RPC, test SQL](phase-01-du-lieu-va-rpc-hoc-phi.md) | không | code xong, đã review (SEALED 9/10), đang chờ merge (PR), chưa deploy |
| 2 | [Tab "Học phí" trong lớp](phase-02-tab-hoc-phi-trong-lop.md) | 1 | code xong, đã review, đang chờ merge (PR), chưa deploy |
| 3 | [Trang "Học phí" chung, Excel, tài liệu](phase-03-trang-hoc-phi-chung.md) | 1, 2 | code xong, đã review, đang chờ merge (PR), chưa deploy |

**Trạng thái:** code xong, review xong (SEALED 9/10, 0 lỗi chặn), đang chờ merge (PR), chưa deploy. `test:class-tuition` 146/146. Cả 105 lệnh trong `verify:all` đều xanh ở local, chạy thành nhiều đợt chứ không phải một lần gộp; phần lớn chạy trước các sửa nhỏ sau review, các lệnh liên quan đã chạy lại (`evidence/temper-results.json`). Giao diện kiểm bằng script Chrome tự động ở local: khung 390px, bàn phím, đối chiếu hai file Excel, lọc và phân quyền. Chưa có người bấm thử, chưa thử Safari, máy thật hay production. Deploy theo mục "Học phí" trong `docs/deployment.md`.

Deploy một lần sau đợt 3. `db push` trước, Vercel sau. Không sửa Edge Function nào.

## Sai khác so với thiết kế (khi làm)

- **Bảng mức riêng dùng khoá `id` riêng**, unique `(class_id, student_id)`. Cặp này không làm khoá chính vì PostgREST coi bảng là bảng nối và làm hỏng `students(count)`.
- **Khoá query trang lớp nằm dưới `ROSTER_KEY`** (`[...ROSTER_KEY, 'tuition']`), để mọi chỗ làm mới danh sách học viên cũng làm mới học phí.
- **Lựa chọn hình thức đóng dùng radio gốc** của trình duyệt, không dùng thành phần tuỳ biến.
- **Lịch sử thanh toán chỉ xem theo từng học viên.** Chưa có lịch sử cả lớp trên giao diện (RPC vẫn hỗ trợ `student` NULL).
- **Lớp chưa đặt mức hiện "Chưa đặt" dù học viên đã đóng tiền.** Tiền đã thu vẫn hiện ở cột "Đã thu"; không suy ra mức từ tiền đã đóng.
- **Bỏ mức học phí không có hộp xác nhận.** Thao tác đảo ngược được bằng cách đặt lại mức, nên không thêm bước hỏi.

## Quy tắc chung

- Số tiền là số nguyên VND. Mức học phí NULL = chưa đặt, 0 = miễn phí.
- Mọi con số lấy từ MỘT hàm SQL nội bộ. Web chỉ hiển thị, không tự cộng lại.
- Đẳng thức phải luôn đúng: **Phải thu + Đóng thừa + Đã thu từ em đã rời lớp = Đã thu + Còn nợ**.
- Khoản đóng/hoàn không sửa, không xoá, chỉ huỷ kèm lý do.
- Học viên không thấy học phí. Không đưa vào báo cáo học tập, thông báo, log, localStorage hay bundle học viên.

## Chi tiết đã chọn khi lập kế hoạch (chưa hỏi người dùng)

| Chỗ | Chọn | Lý do |
|---|---|---|
| Đường dẫn trang chung | Giáo viên `/classes/tuition`, admin `/admin/tuition` | Giữ đúng nhóm route của giáo viên. Đặt dưới `/admin/classes` thì hai mục menu cùng sáng |
| Ghi đóng cho em đã rời lớp | Chỉ khi em đã có khoản ghi ở lớp đó | Để huỷ khoản ghi nhầm rồi ghi lại được |
| Ngày đóng | Từ 2020-01-01 đến hôm nay (giờ VN) | Chặn gõ nhầm năm |
| Trần mỗi số tiền | 1.000.000.000 đ | Chặn gõ thừa số 0 |
| Em quay lại lớp cũ | Mức riêng và tiền đã đóng ở lớp đó dùng lại | Dữ liệu gắn với cặp lớp và học viên |

## Liên quan tới kế hoạch khác

Bốn kế hoạch `261229-1545`, `261229-2146`, `261230-1217`, `261230-1451` đã merge vào `main`, còn chờ deploy. Không chặn việc viết code. Migration mới phải đứng sau `20270118090000`; số migration chờ trong `docs/deployment.md` tăng từ 24 lên 25 nếu deploy gộp.

## Không làm

Thu theo tháng hoặc buổi, hạn đóng, chia đợt, in biên lai, nhắc nợ tự động, thanh toán online, lương giáo viên.

## Đo thành công

- Đổi mức của lớp: em không có mức riêng đổi theo, em có mức riêng giữ nguyên.
- Chuyển em đã đóng sang lớp khác: Đã thu của lớp cũ không đổi, nợ ở lớp cũ biến mất.
- Tổng trên trang chung bằng tổng các tab lớp.
- Giáo viên lớp khác và học viên bị từ chối ở mọi RPC.
