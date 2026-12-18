# Phase 03 sổ từ: ôn tập thẻ bằng FSRS-6, chấm trên server, chưa QA thiết bị thật

**Ngày**: 2026-12-18 17:03
**Trạng thái**: Commit trên nhánh `feat/vocab-flashcard` (sau journal này), chưa push, chưa deploy

## Chuyện gì đã xảy ra

Làm xong luồng ôn tập: action `due` và `review` trong Edge Function `vocab` dùng `npm:ts-fsrs@6.0.1` (FSRS-6), chỉ chạy
trên server. Client có route `/vocab/review` (lật thẻ, 4 nút chấm kèm khoảng ôn dự đoán, phím Space/1–4, màn tổng kết),
nút "Ôn tập (N)" ở `/vocab`, và một ô đến hạn trên trang chủ. Verify chuỗi và E2E desktop đều xanh. Reviewer chấm
8.6, sau sửa lên 9/10, không có lỗi critical.

## Khoảnh khắc đáng nhớ

- **ts-fsrs 6 không giống tài liệu trong đầu tôi.** Probe trong Deno trước khi viết code: `preview()` trả về object chỉ có
  `.map(cb)`, không phải mảng. Ngày dạng ISO string ném `SRSSchemaError`, phải truyền `Date` thật. Grade `0` bị từ chối.
  `DefaultScheduler` là factory bất đồng bộ, nên phải top-level await. Khoảng thẻ mới: 1 phút / 6 phút (330s) / 10 phút /
  8 ngày. Nếu viết theo trí nhớ, cả bốn chỗ này đều sẽ nổ ở runtime.
- **Reviewer bắt những thứ E2E bỏ sót.** Sau khi lật, nút "Lật thẻ" unmount nên focus rơi về body: người dùng bàn phím
  bị kẹt. Space bấm trên nút đang focus kích hoạt hai lần. Một response 409 vẫn bị cộng vào tổng kết. Và khi fetch lại
  thất bại, màn tổng kết lại nói "hết thẻ". Đã sửa, thêm trạng thái `checking` / `failed`.
- **Evidence gate chặn lần đầu** vì tôi diễn đạt lại tiêu chí chấp nhận thay vì chép nguyên văn. Chép lại đúng từng chữ
  thì qua.
- **Chuỗi `verify:all` có một lần đỏ không liên quan.** `verify-edit-exam` nhận 504 với
  `user body write aborted` từ edge runtime local. `edit-exam` không đổi trên nhánh này. Chạy riêng 3/3 xanh, cả chuỗi
  xanh ở lần chạy lại. Đã ghi vào `plans/261216-2015-so-tu-vung-va-flashcard/evidence/phase-03/`. Không giấu, nhưng
  cũng chưa biết nguyên nhân.

## Quyết định

- **Giữ import tĩnh + top-level await `ts-fsrs` cho mọi action `vocab`.** Import động có thể bị bundler lúc deploy loại
  khỏi bundle. Hệ quả đã biết: nếu `ts-fsrs` lỗi khi boot trên remote, cả `vocab` (kể cả list/create của phase 01–02)
  sập theo. Giảm thiểu bằng smoke ôn một thẻ sau deploy và rollback trong `docs/deployment.md`.
- **Chấm trên server, đồng hồ server.** Client chỉ gửi rating và `reps` nó đã thấy. Compare-and-set bằng
  `.eq('reps', reps)` khi UPDATE: 0 hàng thì trả 409 `review_conflict`. Có ca verify chứng minh `now`/`dueAt` client gửi
  lên bị bỏ qua.
- **Chưa QA iPhone/Android cho màn ôn trước deploy.** Đây là lệch so với phase 02, nơi QA thiết bị là điều kiện đóng
  phase. Người dùng chọn chuyển sang smoke sau deploy. Chấp nhận, nhưng ghi rõ là đang nợ.

## Bẫy đã gặp

- `deno check` phải chạy từ `supabase/functions/`. Chạy từ root, `package.json` làm npm resolve sai. Lệnh này sinh ra
  `supabase/functions/deno.lock`, file này không được commit.

## Việc tiếp theo

1. Người dùng, từ máy cá nhân, sau khi backlog B2 ổn định: chạy một đợt deploy theo `docs/deployment.md`, gồm
   `db push` trước, rồi `vocab` và các function xem lại, rồi Vercel. Hạn: sau khi B2 ổn định, chưa có ngày cụ thể.
2. Ngay sau deploy: ôn thử một thẻ trên remote. Nếu `vocab` báo `BOOT_ERROR`, chuyển sang dynamic import
   (reviewer M1) hoặc rollback. Người dùng thực hiện.
3. Cùng smoke đó: QA thật trên iPhone Safari và Android Chrome qua LAN. Nếu không đạt, phase 03 không đóng.
4. Xoá `supabase/functions/deno.lock` trước mọi commit. Người dùng kiểm tra trước khi push.
5. Theo dõi lần 504 `verify-edit-exam`. Nếu lặp lại trên CI, mở ticket riêng.
