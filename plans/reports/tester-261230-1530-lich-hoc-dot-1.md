# Tester report: lịch học cố định + buổi học, đợt 1

Ngày: 2026-12-30. Nhánh: feat/lich-hoc-cua-lop. Chỉ test DB local, không sửa code, không commit, không reset DB.

## 1. Bộ test chạy lại (exit code thật)

| Lệnh | Exit | Thời gian | Kết quả |
|------|------|-----------|---------|
| npm run test:class-schedule | 0 | 2 s | 149/149 đúng (lần trước 145: file migration đổi trên đĩa giữa phiên) |
| npm run verify:schedule-month | 0 | 1 s | đúng |
| npm run verify:role-matrix | 0 | 5 s | đúng |
| npm run test:schema | 0 | 2 s | 37/37 đúng |
| npm run test:class-dates | 0 | 1 s | 76/76 đúng |

Không có FAIL thật. Dòng "FAIL" trong output test:class-schedule là nhãn tự kiểm (`TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai`), không phải lỗi.

## 2. Đua đồng thời (harness riêng, 2 lần chạy, 8 ca)

Mỗi ca dùng hai kết nối DB thật, một bên giữ khóa `for update` 2,5 s để bên kia xếp hàng (chờ 1–2 s, xác nhận có tranh chấp thật).

| Ca | Kết quả | Bất biến |
|----|---------|----------|
| set vs set (2 lịch khác nhau) | scheduled = planned = 36, 3 thứ | OK |
| set N=40 vs cancel buổi 2 | 40/40, 1 hủy, ends_on đúng | OK |
| add vs add, giờ khác nhau | 36/36 | OK |
| add vs add, cùng giờ | 1 thành công, 1 `session_time_taken` | OK |
| move vs move, cùng ô | 1 thành công, 1 `session_time_taken` | OK |
| cancel vs cancel, cùng buổi | 1 thành công, 1 `session_cancelled` | OK |
| clear vs set | 20/20, 2 thứ, không lỗi | OK |
| move vs add, cùng giờ | move thua `session_time_taken`, add thắng | OK |

Run 2 có 8/8 dòng bất biến: count_ok, no_dup, ends_ok đều true, unmoved_off_slot = 0. Harness đã dọn: classes = 0, users = 0. Lớp dev có sẵn (5 lớp) không bị đụng.

## 3. Ca biên tuần tự (lớp tạm, dọn xong: classes = 0, users = 0, profiles = 0)

| Ca | Kết quả |
|----|---------|
| N = 1, 00:00 thứ Hai | 1/1, ends_on = starts_on, đúng |
| N = 200, 7 thứ, 23:30 dài 480 phút (qua nửa đêm) | 200/200, đúng; dời buổi 100 sang 30/09 vẫn 200/200, ends_on cập nhật |
| clear rồi set lại N=5 | 5/5 đúng |
| Thứ Ba/Năm từ 21/02/2028, N=10 | 22/02 đến 23/03, không trùng |
| Thêm buổi 29/02/2028 (năm nhuận) và dời buổi sang 01/03 | 10/10, đúng, không trùng |
| Hủy buổi cuối | 10 hiệu lực, 1 hủy, buổi bù nằm ở cuối (23/03) |
| Lớp đã bắt đầu (09/12/2026, T2/T4), N=10 | 10/10; 6 buổi đã qua |
| N = số buổi đã qua (6), N-1, N+1 | N=6 và N-1: lỗi `planned_below_held`; N+1 cũng lỗi (xem mục 4) |
| Dời buổi tương lai về quá khứ (29/12, hôm qua) | chấp nhận, không lỗi |
| Thêm buổi vào quá khứ (10/12 08:00) | chấp nhận |
| Đổi starts_on lùi/tới sau khi lớp đã có buổi đã qua | lỗi `schedule_started` |

Lưu ý: ca "N=held+1" bị lỗi `planned_below_held` giống N=held. Đây là kết quả cần xác nhận, không phải lỗi phần mềm chắc chắn (xem mục 4).

## 4. Phát hiện cần xử lý

1. **[Trung bình] `class_schedule_clear` không reset `starts_on`/`ends_on`.** Sau clear, lớp còn `starts_on = 2027-01-04`, `ends_on = 2027-09-30`, `planned_sessions = NULL`. Ngày kết thúc cũ vẫn hiện ở chỗ dùng `ends_on`. Cần quyết định: clear có nên xóa ngày không.
2. **[Trung bình] Thông báo `planned_below_held` không nói số tối thiểu.** Với lớp có 6 buổi đã qua, N=6 bị từ chối. Chưa xác định được N tối thiểu hợp lệ (kept gồm buổi đã qua + buổi dời/thêm tay). UI cần hiện số tối thiểu, và cần test cho ngưỡng này.
3. **[Cần quyết định sản phẩm] Dời buổi vào quá khứ và thêm buổi vào quá khứ đều được chấp nhận.** Spec im lặng. Hiện không có ràng buộc `before_now`.
4. **[Cần quyết định] `starts_on` không đổi được sau khi lớp đã có buổi đã dời/thêm tay** (`schedule_started`). Đúng hướng bảo vệ, nhưng UX nên giải thích.
5. **[Trung bình] Đua đồng thời chưa có trong bộ test commit.** Chỉ có trong harness scratchpad, không đưa vào repo. Đề xuất đưa một ca set vs cancel và add vs add vào `supabase/tests/class-schedule.sql` (cần kết nối thứ hai, nên dùng script riêng).
6. **[Trung bình] `schedule-draft.ts` không có test tự động.** `inputOf` dùng `Number(planned)`, nên `'1e2'` thành 100 và qua được. Cần test cho chuỗi đầu vào lạ.
7. **Tiêu chí phase-01 chưa có test tự động:** bàn phím trên lưới lịch, 375 px không cuộn ngang, độ tương phản sáng/tối, debounce preview 300 ms, `prefers-reduced-motion`, copy "Đang sửa lịch cũ". Buổi 00:30/23:30 theo giờ VN mới kiểm ở SQL, chưa kiểm trên máy không đặt múi giờ VN.

## 5. Không tìm thấy lỗi nào trong

- Bất biến đếm (scheduled = planned), không trùng giờ, ends_on = ngày buổi cuối, qua năm nhuận 2028, N = 1 và N = 200, 7 ngày/tuần, 23:30 qua nửa đêm.
- Tranh chấp đồng thời: không có buổi trùng hoặc đếm sai trong 8 ca, 2 lần chạy.

## Câu hỏi chưa giải quyết

- N tối thiểu hợp lệ cho lớp đã bắt đầu là bao nhiêu (mục 4.2)?
- Có cho phép dời/thêm buổi vào quá khứ không (mục 4.3)?
- Clear có xóa `starts_on`/`ends_on` không (mục 4.1)?

Status: DONE_WITH_CONCERNS
