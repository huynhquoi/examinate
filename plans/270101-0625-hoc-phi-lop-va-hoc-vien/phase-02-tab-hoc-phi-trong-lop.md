# Đợt 2: tab "Học phí" trong lớp

## Context Links

- [plan.md](plan.md) · [đợt 1](phase-01-du-lieu-va-rpc-hoc-phi.md)
- Mẫu: `src/features/teacher/classes/class-dates-dialog.tsx` (hộp thoại), `use-student-goal.ts` (mutation và câu báo lỗi), `src/features/teacher/table/` (bảng)

## Overview

Ưu tiên P2. Code xong, đã review. Đang chờ merge (PR), chưa deploy. Giáo viên và admin dùng chung tab này trong trang lớp.

## Key Insights

- `class-detail.tsx` có mảng `TABS`; thêm một mục và một panel là đủ cho cả `/classes/:id` và `/admin/classes/:id`.
- Chưa có hàm định dạng VND trong `src`.
- Xoá lớp đi thẳng qua `supabase.from('classes').delete()`, nên lỗi `23503` hiện câu trong `WRITE_ERRORS` của `use-classes.ts`. Câu đó chưa nhắc học phí.

## Requirements

- **Các con số:** Phải thu, Đã thu, Còn nợ. Dòng phụ chỉ hiện khi khác 0: "Đóng thừa", "Đã thu từ em đã rời lớp".
- **Mức của lớp:** hiện mức, nút đặt/sửa. Chưa đặt thì ghi "Chưa đặt học phí", không hiện 0 đ.
- **Bảng từng em:** tên, phải đóng (nhãn "Mức riêng" kèm lý do nếu có), đã đóng, còn nợ, trạng thái: Đã đủ | Còn nợ | Chưa đóng | Đóng thừa | Miễn phí | Chưa đặt. Em đã rời lớp nằm ở nhóm riêng bên dưới.
- **Thao tác mỗi em:** Ghi đóng, Hoàn tiền, Đặt mức riêng, Lịch sử. Em đã rời lớp không có "Đặt mức riêng".
- **Ghi đóng:** số tiền điền sẵn bằng phần còn nợ, ngày mặc định hôm nay (giờ VN), hình thức, ghi chú.
- **Lịch sử:** mọi khoản, người ghi, lúc ghi. Dòng đã huỷ bị gạch và kèm lý do. Nút Huỷ bắt nhập lý do.
- Dùng được trên điện thoại và bằng bàn phím.

## Architecture

- `src/features/teacher/tuition/`:
  - `format-vnd.ts`: `formatVnd(1500000)` → `1.500.000 đ`; `parseVnd` nhận chữ số, dấu chấm, khoảng trắng; từ chối số âm, số lẻ, chữ
  - `tuition-status.ts`: chọn nhãn từ số server trả, hàm thuần
  - `use-class-tuition.ts` (đọc), `use-tuition-mutations.ts` (ghi, mã lỗi → câu tiếng Việt)
  - `class-tuition-panel.tsx`, `tuition-student-table.tsx`, `tuition-entry-dialog.tsx` (đóng và hoàn), `tuition-amount-dialog.tsx` (mức lớp và mức riêng), `tuition-history-dialog.tsx`
- Query key bắt đầu bằng `['tuition']`. Mọi lần ghi làm mới cả nhóm này. Xếp lớp, đưa khỏi lớp hay xoá học viên cũng phải làm mới nhóm này.
- `requestId` tạo MỘT lần khi mở hộp thoại, giữ nguyên khi bấm lại sau lỗi mạng. Sửa nội dung sau khi server báo lỗi dữ liệu thì vẫn dùng được, vì chưa có dòng nào được ghi. Nhận `request_conflict` thì báo mở Lịch sử để kiểm.

## Related Code Files

- Tạo: các file ở trên, `scripts/verify-tuition-format.ts`
- Sửa: `src/routes/teacher/class-detail.tsx`, `src/features/teacher/use-classes.ts` (câu `23503`, làm mới query), `package.json` (`verify:tuition-format` trong `verify:all` và `verify:offline`)

## Implementation Steps

1. `format-vnd.ts`, `tuition-status.ts` và script kiểm offline.
2. Hook đọc, hook ghi, bảng câu báo lỗi cho đủ mã của đợt 1.
3. Panel, bảng, các hộp thoại. Mỗi file dưới 200 dòng.
4. Gắn tab. Sửa câu báo lỗi xoá lớp: nhắc cả khoản học phí.
5. Chạy typecheck, lint, `verify:offline`, build, `verify:student-bundle`.
6. Mở app local bằng tài khoản giáo viên và admin, đi hết các thao tác.

## Todo List

- [x] Định dạng tiền và trạng thái, có kiểm offline (`format-vnd.ts`, `tuition-status.ts`, `verify:tuition-format`)
- [x] Hook và câu báo lỗi (`use-class-tuition.ts`, `use-tuition-mutations.ts`)
- [x] Panel, bảng, hộp thoại (`src/features/teacher/tuition/`)
- [x] Gắn tab, sửa lỗi xoá lớp (`class-detail.tsx` tab "Học phí"; câu `23503` trong `use-classes.ts` đã nhắc khoản học phí)
- [x] Kiểm giao diện bằng script Chrome tự động ở local, cả khung 390px và bàn phím (chưa có người bấm thử, chưa thử Safari hay máy thật)

## Success Criteria

- Ghi đóng, hoàn, huỷ, đặt mức xong thì số đổi ngay, không phải tải lại trang.
- Bấm đúp nút lưu chỉ có một dòng. Mất mạng sau khi server đã ghi rồi bấm lại: vẫn một dòng.
- Đưa một em đã đóng ra khỏi lớp: em chuyển xuống nhóm "Đã rời lớp", Đã thu không đổi.
- Xoá lớp đã có khoản đóng hiện câu báo lỗi đúng lý do.
- Bundle học viên không có `features/teacher/tuition`.

## Risk Assessment

| Rủi ro | Cách xử lý |
|---|---|
| Gõ thừa số 0 | Hiện số đã định dạng ngay dưới ô nhập; trần 1 tỷ |
| Ngày lệch múi giờ | Giữ chuỗi `YYYY-MM-DD`, không đi qua `Date` |

## Security Considerations

Ẩn nút chỉ để hiển thị, RPC mới là lớp chặn. Không ghi số tiền hay tên học viên vào console hay localStorage.

## Next Steps

Đợt 3 dùng lại `format-vnd.ts` và query key.
