# Tester: đợt 3 thông báo trong app (nhánh feat/thong-bao)

Ngày: 2026-12-30. Chạy local, DB local (không đụng remote, không db:reset). Không sửa code/test/config/docs, không commit.

## Tổng kết
- Lệnh chạy: 95 (92 script từ `verify:all` + `npx tsc -b`, `lint`, `build`). Đủ 92/92 script trong `verify:all` có dòng kết quả.
- Lần chạy đầu: 94 pass, 1 fail.
- Sau rerun cô lập: 95/95 exit 0.
- Thời gian toàn bộ: ~2 phút 48 giây (03:21:49 → 03:24:37 UTC).
- Raw JSON: `/private/tmp/claude-357639058/s/091954876184/scratchpad/raw-b3.json`

## Lỗi
**`npm run verify:role-matrix`**: exit 1 ở lần chạy đầu (dòng gốc giữ nguyên trong JSON).
- Dòng tóm tắt gốc chỉ lưu dòng PASS cuối: `score-conversion?action=read → 401`. Runner không lưu log đầy đủ nên không có dòng FAIL thật. Vì vậy không xác định được phép thử nào hỏng.
- Rerun cô lập (3 lần, log lưu tại `/private/tmp/claude-357639058/s/091954876184/scratchpad/rerun-role-matrix*.log`): exit 0 cả 3 lần, 292 dòng, 0 dòng FAIL, harness tự kiểm PASS.
- Nguyên nhân chưa chứng minh. Giả thuyết (chưa kiểm): chạy song song với chuỗi `test:*`/`verify:*` có thể xoá user fixture giữa chừng, khiến token cũ trả 401. Cần log gốc để xác nhận.
- Kết luận: không xác nhận được lỗi thật của code. Đánh dấu là flaky chưa rõ nguyên nhân, không phải pass sạch.

## Cảnh báo không chặn
- `npm run lint`: 0 error, 6 warning `react-refresh/only-export-components`, ở `breadcrumb-label-context.tsx`, `ui/badge.tsx`, `ui/button.tsx`. Không thuộc phần thông báo.
- `npm run build`: cảnh báo chunk > 500 kB (không lỗi).

## Dữ liệu còn sót trong DB local (chỉ báo cáo, không xoá)
- `public.notifications`: 1 dòng (`submitted`, chưa đọc), tạo 03:06:52 UTC, trước khi chạy lần này nên không phải do đợt chạy này.
- Lần chạy này không tạo classes, exams, students hay auth users mới (đếm trước/sau khớp). Hai lần rerun role-matrix tự dọn.
- Đề/lớp tên giống fixture có từ trước (ví dụ `[TEST] Đề mẫu 2 câu Part 5`, `[QA temper] ETS 2023 test 02`, `[DEV] ...`, `[PRACTICE-SCOPE] ...`, lớp `QA`, `P9 thử`, `TF106`). Tạo từ 09-2026 đến 12-2026, không phải từ đợt này.

## Việc chưa làm / đề xuất
1. Sửa runner để lưu full stdout/stderr theo từng lệnh (hiện chỉ lưu một dòng tóm tắt), để lần fail sau có log thật.
2. Chạy `verify:role-matrix` lại trong chuỗi tuần tự (không song song) vài lần để xem có tái hiện lỗi 401 không.
3. Chưa có test riêng cho cờ thông báo trên UI/chuông (ngoài các `test:notifications`, `verify:notification-links`) — ngoài phạm vi lượt chạy này, cân nhắc sau.

## Câu hỏi chưa giải quyết
- Dòng FAIL gốc của `verify:role-matrix` là phép thử nào? Không lấy lại được từ JSON.
- Có muốn dọn dòng `notifications` và các fixture cũ? Chờ xác nhận của bạn.

**Status:** DONE_WITH_CONCERNS
**Summary:** 95 lệnh, 94 pass ở lượt đầu; `verify:role-matrix` fail một lần không rõ nguyên nhân, rerun 3/3 pass. Không có lỗi tsc/build. Còn 1 dòng notification cũ và fixture cũ trong DB local, chưa xoá.

## Lượt chạy thứ hai, trên code cuối (có lưu log đầy đủ)
- Chạy lại vì `use-notifications.ts` được sửa sau lượt đầu (m7 của review). 95 lệnh: 94 pass, 1 fail.
- `verify:role-matrix` đạt trong cùng cách chạy song song.
- `verify:vocab-books-fn` hỏng: `TimeoutError` khi gọi function, ngay sau một câu trả lời 401. Không có dòng FAIL nào. Chạy riêng lại: 3/3 đạt, 96 PASS.
- Runtime local ghi `user body write aborted`. Giả thuyết: function từ chối trước khi đọc body nên request kế tiếp bị treo. Lỗi `role-matrix` ở lượt đầu cũng dừng ngay sau một dòng 401, nhưng không còn log để xác nhận. Đợt 3 không sửa Edge Function nào.
- Trình duyệt (chuông): 30/30 đạt.
