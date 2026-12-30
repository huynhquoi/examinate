# Review đợt 1: danh sách lớp, Tổng quan, quản lý học viên

Kết luận: **REWORK** (7/10). 0 critical, 1 high, 2 medium, 4 low. Không thấy lỗ quyền.

## Đã tự chạy
- `typecheck`, `verify:breadcrumbs`, `verify:class-teaching-hints`, `test:class-overview` (29/29), `test:schema`: đạt.
- Đo chi phí RPC trên DB local, dữ liệu giả, trong transaction rồi rollback (đã kiểm: không còn hàng nào).
- Không chạy: `verify:all`, script tạo tài khoản (`verify:remove-from-class`, `verify:role-matrix`), lint, build, trình duyệt.

## High

### H1. `class_list_stats` vượt `statement_timeout` 8s khi bài giao tích lại
`supabase/migrations/20270110090000_class_overview.sql:30-46` (`class_overdue`), gọi ở `:130`, `:206`, `:273`; thêm `:254-256`.

`assignment_outcome` (plpgsql) bị gọi một lần cho MỖI cặp (bài đã hết hạn x học viên), trên toàn bộ lịch sử, kể cả lớp đã kết thúc. Nhánh `vocab_book` mỗi lần quét cả sổ, join `vocab_cards`, gộp toàn bộ `vocab_review_events` của em đó. Bản `class_list_stats` cũ không gọi hàm này.

Đo (25 em/lớp, sổ 600 từ, mỗi em 150 thẻ, 450 lượt ôn, 20 lượt thi):

| Lớp | Bài hết hạn mỗi lớp (đề + sổ) | list | overview | progress |
|---|---|---|---|---|
| 8 | 20 + 20 | 4,2s | 1,1s | 0,5s |
| 8 | 26 + 26 | 5,9s | 1,5s | 0,8s |
| 8 | 40 + 40 | **10,5s** | 2,5s | 1,2s |

Chỉ bài đề thì rẻ (10 bài/lớp: 49ms); chi phí nằm ở bài sổ từ.

Kịch bản: 8 lớp, mỗi tuần 1 đề + 1 sổ, sau khoảng 9 tháng admin mở `/admin/classes` nhận "canceling statement due to statement timeout": mất số 7 ngày và mọi nhãn. Học viên ôn nhiều hơn thì tới sớm hơn. Sau đó tab Tiến độ cũng sẽ tới ngưỡng, mà cả trang lớp bị gate theo query đó (`src/routes/teacher/class-detail.tsx:52`).

Sửa:
- Viết `class_overdue` kiểu tập hợp: bài đề dùng một `not exists` trên `practice_attempts`; bài sổ tính `first_at` mỗi (em, sổ) MỘT lần rồi so với từng `created_at`/`new_words`. Giữ đúng định nghĩa của `assignment_outcome` và thêm test so hai bên.
- `class_list_stats`: bỏ lớp đã kết thúc khỏi phép tính quá hạn (cần quyết định sản phẩm).
- `class_overview`: tính `class_overdue` và `tallied` chung một lần, hiện đang chấm hai lần.

## Medium

### M1. "Không có bài giao nào đang mở" sai khi mọi em đã xong hoặc lớp chưa có em
`supabase/migrations/20270110090000_class_overview.sql:261` (`t.finished < c.students`), `src/features/teacher/classes/class-assignments-watch.tsx:10`.

Kịch bản: giao 2 đề, cả lớp nộp xong trước hạn. Ô "Bài giao đang mở" ghi 2, khối ngay dưới ghi không có bài nào đang mở. Lớp 0 em: `0 < 0` sai, cũng vậy.

Sửa: đổi câu thành "Không có bài giao nào cần theo dõi.".

### M2. Số ở "Cần xử lý" có thể lệch danh sách lọc
`src/routes/teacher/class-detail.tsx:39`, `class-overview-panel.tsx`.

`class_progress` được mount ở cấp trang nên đổi tab không tải lại; `class_overview` mount lại mỗi lần về tab Tổng quan và tải lại khi quá 30s.

Kịch bản: mở lớp, để một lúc, một bài tới hạn (hoặc một em tạo mới ở máy khác). Sang tab khác rồi về Tổng quan: "3 học viên có bài quá hạn"; bấm vào ra 2 dòng, header và chip cũng là số cũ. F5 hoặc focus lại cửa sổ thì khớp. Vi phạm tiêu chí "số bằng đúng số dòng".

Sửa: `refetchOnMount: 'always'` không đủ (observer không mount lại); gọi `progress.refetch()` khi `openTab` chuyển tab, hoặc để `class_overview` và `class_progress` được invalidate cùng lúc khi vào tab Tổng quan.

## Low
- L1. Lớp đã kết thúc vẫn chọn được và không có nhãn ở hộp chuyển lớp (`people/bulk-class-dialog.tsx:45`) và tạo học viên (`people/student-create-dialog.tsx:47`). Đã có `ended` trong options mà chỉ `assignment-class-select` dùng. Thẻ lớp đã kết thúc vẫn hiện "bài đến hạn", "quá hạn".
- L2. Sĩ số lấy `students(count)` (`use-classes.ts:77,88`) gồm cả hàng GV/admin còn `class_id` (chỉ xảy ra khi thêm admin bằng SQL hoặc dữ liệu cũ); Tổng quan, Tiến độ, stats thì loại. Khi đó lớp hiện "1 học viên", danh sách rỗng, không xoá được và không gỡ được từ UI.
- L3. `useClasses` lỗi ở trang lớp thì mất im lặng tên lớp, nút Giao bài, bánh răng (`class-detail.tsx:40`). Thêm `ErrorNote`.
- L4. Test: không có ca sổ từ ĐANG HIỆN quá hạn trong `class-overview.sql`, không có ca "có học" chỉ từ ôn từ, không có ca 409 `partial_remove`. Bắt buộc bổ sung ca sổ từ khi sửa H1. "Năng lực theo Part" của admin chỉ tính đề do chính admin đó tạo (RPC cũ) trong khi ô "Bài nộp" tính mọi đề, không có chú thích; chỉ lệch khi có hơn một người tạo đề.

## Đã kiểm, ổn
- `class_overview`, `class_set_ended`, `class_progress` qua `can_manage_class`; hàm nội bộ thu hết quyền; client không ghi được `ended_at`.
- `remove-from-class`: RLS theo lớp, lọc `class_id` ở cả đọc và ghi, không gỡ được em lớp khác; 1..50 id, không trùng.
- `assignment_create` chặn `class_ended`; nút Giao bài có ở trang lớp (yêu cầu thêm), ẩn khi kết thúc.
- Tab Học viên chỉ ẩn, hộp thoại mật khẩu giữ ở cấp panel.

## Câu hỏi chưa rõ
- Lớp đã kết thúc có còn cần đếm quá hạn, và có nhận thêm học viên không?
- Kiểm trình duyệt (lớp thử, `/admin/classes`, 375px) đã làm chưa? Tôi không chạy.

## Soát lại (sau khi sửa)

Kết luận mới: **SEALED, 9/10**. Không còn lỗi Critical, High, Medium. Thay cho kết luận REWORK ở trên.

| Lỗi | Trạng thái | Cách kiểm |
|---|---|---|
| H1 | Đã sửa | Đo lại + fuzz đối chiếu, trong transaction rollback |
| M1, M2 | Đã sửa | Đọc code |
| L1, L2, L3 | Đã sửa | Đọc code |
| L4 | Đã sửa | `test:class-overview` 36/36, `verify:remove-from-class` đạt |

H1, `class_list_stats` / `class_overview` / `class_progress`, 8 lớp x 25 em, mọi bài đã hết hạn:

| Bài đề + bài sổ mỗi lớp | Trước | Sau |
|---|---|---|
| 20 + 20 | 4,2 s / 1,1 s / 0,5 s | 76 / 21 / 22 ms |
| 26 + 26 | 5,9 s / 1,5 s / 0,8 s | 76 / 23 / 23 ms |
| 40 + 40 | 10,5 s / 2,5 s / 1,2 s | 81 / 24 / 24 ms |
| Nặng, 20 + 20 | 6,2 s / 1,4 s / 0,7 s | 264 / 63 / 62 ms |

Fuzz: 8 seed, có đề/sổ ẩn, sổ rỗng, thẻ `reps` 0, thẻ đã học không có review event, mốc trùng `created_at`, lượt chưa nộp. 7680 cặp, lệch 0.

Đã chạy: typecheck, lint, build, `test:class-overview`, `test:schema`, `test:assignments`, `verify:breadcrumbs`, `verify:class-teaching-hints`, `verify:student-bundle`, `verify:remove-from-class`, `verify:role-matrix`. Hai script cuối tạo tài khoản ở DB local rồi tự dọn. Không chạy lại `verify:all` và trình duyệt (tester báo 91/91 và đã kiểm GV/admin 390px).

Còn lại, không chặn:
- L5 (mới, Low): `class-detail.tsx` ghi "The overview tab refetches when opened", nhưng `staleTime` 30 s nên mở lại trong 30 s thì Tổng quan dùng cache, còn `progress` được tải lại. Số chỉ lệch nếu dữ liệu đổi đúng trong 30 s đó. Muốn khớp hẳn: `refetchOnMount: 'always'` cho `useClassOverview`; tối thiểu thì sửa comment.
- Todo "Kiểm trên trình duyệt với lớp thử" trong phase file còn chưa tick.
- Câu hỏi sản phẩm: lớp đã kết thúc vẫn hiện bài đến hạn/quá hạn và vẫn nhận thêm học viên (nay có nhãn). Giữ hay bỏ?

### Chốt đợt 1
L5 đã sửa (`refetchOnMount: 'always'`). AC1–AC7 đạt, bằng chứng từng mục ở `evidence/inspection-verdict.json`. Lưu ý ở AC5: nếu một em rời lớp đúng giữa lúc kiểm và ghi thì không còn "tất cả hoặc không" (409 `partial_remove`).
