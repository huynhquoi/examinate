# Review: đợt 3, thông báo trong app (feat/thong-bao, chưa commit)

**Status:** DONE_WITH_CONCERNS · **Score:** 8/10 · critical 0, important 2, minor 6

Không chạy test suite. Chứng minh bằng SQL trong BEGIN…ROLLBACK trên DB local (fixture mượn từ `supabase/tests/notifications.sql`).

## Important

### I1. `due_soon` vẫn nói "bạn chưa làm xong" sau khi em đã xong (đã chứng minh)
`src/features/notifications/notification-text.ts` (case `due_soon`); `visible_notifications()` trong migration không xét hoàn thành.
Kịch bản: được nhắc, em nộp bài, dòng vẫn hiện, chưa đọc, "Bài sắp hết hạn, bạn chưa làm xong"; qua hạn thành "Bài đã quá hạn, vẫn làm được" dù em đã nộp đúng hạn.
Sửa: ẩn dòng `due_soon` khi em đã xong (`assignment_outcome(a.id, student).completed_at is null`, chỉ cho kind này), thêm phép thử. Rẻ hơn: đổi câu thành trung tính ("Nhắc hạn bài được giao").

### I2. Quét gọi `assignment_outcome` cho mọi cặp bài sổ từ cũ × em có ôn từ trong 24h (đã chứng minh)
Migration, CTE `active` (nhánh `vocab_review_events`), `watched.recent`, `finished`.
Đo: 1 lớp, 30 em, 60 bài sổ từ cũ đã xong, sổ 600 từ: 1805 lần gọi, 1,5 s mỗi lần quét (5 phút một lần). Tăng tuyến tính theo lịch sử giao bài và số lớp, không giảm vì dòng `assignments` không hết hạn. 10 lớp như vậy khoảng 15 s.
Sửa: mọi `completed_at` của sổ từ đều là một `first_at` (lần ôn ĐẦU của thẻ), nên nhánh vocab của `active` chỉ cần em có thẻ được ôn lần đầu trong 24h (`group by student, card having min(reviewed_at) >= v_since`). Có thể thêm giới hạn tuổi bài sổ từ được xét (vd. hạn trong 30 ngày) nếu chấp nhận không báo nộp quá muộn.

## Minor

- **m1 (đã chứng minh).** Đổi hạn lúc đề/sổ đang ẩn: `class_unfinished` bỏ đề ẩn nên không ghi `due_changed`; bật lại, em không bao giờ được báo. Migration, `assignment_set_due`. Sửa: chấp nhận và ghi chú, hoặc chặn đổi hạn khi ẩn.
- **m2 (đã chứng minh).** "Đánh dấu đã đọc tất cả" đánh dấu cả dòng đang bị ẩn (đề ẩn, lớp cũ) và dòng mới tới mà người dùng chưa thấy; bật đề lại thì dòng hiện là đã đọc. `notification_mark_read`, `p_ids is null`. Sửa: join `visible_notifications()` khi NULL.
- **m3 (đọc code).** `notification-list.tsx`: nút "Đánh dấu đã đọc tất cả" và "Xem thêm" bị gỡ khỏi DOM ngay khi bấm, người dùng bàn phím mất focus (rơi về body). Sửa: giữ nút, `disabled`/`aria-disabled`, hoặc chuyển focus về tiêu đề/danh sách.
- **m4 (đọc code).** `notification-list.tsx` "Thử lại" sau khi "Xem thêm" lỗi gọi `reload()`, bỏ các trang đã tải. Sửa: lưu `before` của lần lỗi.
- **m5 (đọc code, chưa chứng minh trên trình duyệt).** Giáo viên đang ở (hoặc vừa rời < 30 s) trang kết quả, bấm thông báo `submitted`: TanStack `staleTime` 30 s nên số cũ còn nguyên. Chấp nhận được; nếu sửa thì không được import `features/teacher` vào chuông.
- **m6 (đọc code).** `scripts/verify-role-matrix.ts`: với `notification_mark_read` điều kiện "không có gì của người khác" luôn đúng (hàm void), nhãn nói quá. Cách ly đã có ở test SQL. Sửa nhãn.

## Sạch
- `assignment_create` / `assignment_set_due`: so với bản 20270110 / 20270105, không mất kiểm tra nào (quyền, `class_ended`, loại, hạn, Part, số từ; `create or replace` giữ grant).
- Quyền: bảng deny-all; `visible_notifications`, `notification_scan` không role client nào gọi được (kiểm `proacl`); lọc theo `auth.uid()` và role đọc từ DB.
- Trùng: unique `nulls not distinct` + `on conflict`; đổi hạn A→B→A không tạo dòng mới. pg_cron không chạy chồng cùng job.
- Phân trang theo `created_at` microsecond; chống câu trả lời cũ bằng version; đổi tài khoản dựng lại bằng `key`; không TanStack trong khung học viên.
- Đường dẫn không bao giờ tới `/do`; admin tới `/admin/classes/...`.
- Tài liệu (CLAUDE.md, deployment.md) khớp code. Cron local đã chạy `succeeded`.

## Yêu cầu chưa có test
- Hành vi chuông (đổi tài khoản, tab ẩn, lỗi mạng giữ số cũ, bấm khi đang Thi thử): chỉ kiểm tay; todo "thử trình duyệt ba role" còn mở.
- SQL: giáo viên là admin; em vào lớp sau lúc giao được `due_soon`; xóa lớp; em đã xong sau `due_soon` (I1).

## Ghi chú
- Xóa bài giao đúng lúc quét: lỗi FK làm hỏng cả lần quét, lần sau tự lành (suy luận, không cần sửa).
- Spec ghi `submitted` chỉ khi số tăng; code thêm điều kiện `latest > created_at` (đúng, nên cập nhật phase file).

## Câu hỏi còn mở
- I2: có chấp nhận giới hạn tuổi bài sổ từ được báo nộp muộn không?

## Kiểm lại sau khi sửa

**Status:** DONE · **Score:** 9/10 · critical 0, important 0, minor mới 1 · **Quyết định: SEALED**

- I1 (lời nhắc sau khi đã xong): ĐÃ SỬA. Đọc `visible_notifications()` (chỉ lọc `due_soon` theo `assignment_outcome`), hàm trên DB local đúng bản này; test SQL 61/61 tự chạy.
- I2 (quét chậm): ĐÃ SỬA. Đo lại cùng cỡ (30 em, 60 bài sổ cũ, sổ 600 từ): 61 ms mỗi lần quét, trước 1,5 s. Đối chiếu ngẫu nhiên `notification_scan()` thật với `assignment_outcome` (900 cặp, 463 đã xong, 372 phải báo): 372 dòng `submitted`, lệch 0. Dữ liệu có: thẻ `reps = 0`, chữ hoa/khoảng trắng, lượt ôn trước lúc giao, trùng mốc giờ, sổ học hết và chưa hết. Thêm/bớt từ: hai bên cùng tính trên từ hiện có (đọc code). Bài đề vẫn gọi `assignment_outcome` từng cặp, chỉ cho đề vừa có lượt nộp.
- m1 (đổi hạn lúc đề ẩn): ĐÃ SỬA. Đọc `assignment_set_due` (không còn dùng `class_unfinished`); test SQL "đổi hạn lúc đề ẩn" và "đề hiện lại" PASS.
- m2 (đọc tất cả đụng dòng ẩn): ĐÃ SỬA. `notification_mark_read` lọc qua `visible_notifications()`; test SQL PASS. Dòng mới tới mà chưa tải về nhưng đang hiển thị được vẫn bị đánh dấu, chấp nhận được với nghĩa "tất cả".
- m3 (mất focus): ĐÃ SỬA theo đọc code (`headingRef` / `focusLastRow`); kịch bản trình duyệt của tác giả có kiểm, tôi không chạy.
- m4 (Thử lại mất trang): ĐÃ SỬA theo đọc code (`lastBefore`); như trên.
- m5 (trang kết quả số cũ): ĐÃ SỬA theo đọc code. Đang mở trang: refetch khi `location.key` đổi. Vừa rời trang: hai query có `gcTime: 0` nên mở lại là tải mới. Trình duyệt: chỉ dựa vào kịch bản của tác giả.
- m6 (nhãn role matrix): ĐÃ SỬA. Đọc diff.

### Mới
- **m7 (minor, đọc code).** `src/features/notifications/use-notifications.ts`, `markRead`: `if (ids === null) void loadList(null)` chạy mọi lần, nên bấm "Đánh dấu đã đọc tất cả" sau khi đã "Xem thêm" thì danh sách bị thu về 20 dòng đầu (focus vẫn ở tiêu đề, không mất dữ liệu). Sửa: chỉ tải lại khi lúc bấm đang có lượt tải dở.

### Đã chạy / chưa chạy
Chạy: test SQL thông báo 61/61, `verify:notification-links`, `tsc -b`, eslint các file đổi (0 lỗi), script kiểm bundle học sinh trên `dist` dựng lúc 10:22. Không chạy: `verify:all`, kịch bản trình duyệt.

**Sau lần kiểm lại (tác giả ghi):** m7 đã sửa. `markRead` chỉ tải lại đúng trang đang tải dở khi bấm. Trình duyệt: 31 dòng vẫn còn đủ sau "Đánh dấu đã đọc tất cả".
