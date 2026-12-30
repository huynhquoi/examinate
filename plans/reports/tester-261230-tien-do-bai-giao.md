# Tester: Đợt 2 (Tiến độ, kết quả bài giao, giao nhiều lớp)

Branch `feat/tien-do-bai-giao` (working tree, chưa commit). Phạm vi: local only, không chạy `:remote`. Không sửa source, test, migration, docs. Không commit.

## Kết quả

**Status:** DONE_WITH_CONCERNS

- Tổng 93 lệnh (90 mục `verify:all` + `npx tsc -b` + `npm run build` + `npm run lint`; `verify:student-bundle` đã nằm trong 90).
- Lần chạy đầu: 91 pass, 2 fail: `test:xlsx-update` (rc 3, 1/29 FAIL) và `verify:dictation-fn` (rc 1, 2 FAIL). Cả hai chạy khi 4 chuỗi song song.
- Chạy lại tuần tự, một mình: cả hai đều pass (`test:xlsx-update` 29/29, `verify:dictation-fn` rc 0). Nguyên nhân: test kiểm tra trạng thái toàn cục (checksum / đếm hàng `practice_attempts`, `dictation_attempts`, `vocab_cards`) trên DB local dùng chung. Các suite chạy song song commit dữ liệu vào cùng DB nên test thấy hàng lạ. Không phải lỗi code, nhưng là điểm yếu cô lập test.
- `test:class-results` (suite của phase này): 57/57, chạy 4 lần liên tiếp (1 lần trong chuỗi + 3 lần lặp), kết quả giống nhau mỗi lần. Không thấy flaky.
- `npx tsc -b`: rc 0, không lỗi.
- `npm run build`: rc 0, built in 5.65s. Cảnh báo: chunk > 500 kB sau minify (chưa xác định có sẵn trên main).
- `npm run lint` (`eslint .`): 0 error, 8 warning. Trong đó có `src/features/teacher/classes/progress-cells.tsx` (file thuộc đợt 2, react-refresh/only-export-components, 2 warning). Còn lại: `breadcrumb-label-context.tsx`, `ui/badge.tsx`, `ui/button.tsx`.

## Thời gian

- Bốn chuỗi chạy song song, wall time khoảng 2.5 phút.
- Tổng thời gian lệnh nối tiếp (ước tính): SQL chain 49s, tsx-a + tsx-b 138s, build chain 32s.
- Chậm nhất: `verify:delete-exam` 15s, `verify:exam-import` 9s, `verify:student-bundle` 11s. Không có suite nào dài bất thường.
- Không đo hiệu năng tính bài giao cho lớp (xem Gap).

## Đánh giá độ phủ theo Success Criteria và RPC

Đánh giá bằng đọc `supabase/migrations/20270111090000_class_progress_assignment_results.sql` và `supabase/tests/class-progress-assignment-results.sql` (225 dòng, 57 phép thử). Không có công cụ line coverage cho SQL.

Đã phủ tốt:
- `assignment_progress`: điểm lấy từ đúng lượt hoàn thành (500, không phải 700), lượt trước hạn không tính, nộp trễ = `late`, bài theo Part chỉ đếm Part được giao, số câu/đúng.
- `class_progress`: điểm mới nhất và trước đó, số bài đã xong / tổng (bài ẩn bị loại), quá hạn, ngày học 7 ngày theo giờ VN đúng mép.
- `assignment_create_many`: lỗi một lớp thì không lớp nào được giao (kiểm bằng subtransaction), lớp trùng chỉ giao một lần, GV lớp khác / GV bị khoá / lớp đã kết thúc / đề ẩn / mảng rỗng / NULL đều bị chặn.
- `student_goal_set`: quyền GV lớp mình, GV lớp khác (42501), học viên tự đặt (42501), admin, mục tiêu 5/995/652/0/-10 (22023), bỏ mục tiêu bằng NULL.
- `student_goals`: học viên và GV không đọc / ghi được trực tiếp.
- Hàm nội bộ `assignment_attempt`, `students_active_days`: revoke, trả 42501 cho `authenticated`.

Gap (các ca nên thêm):
1. `class_progress`: không có test từ chối. Thiếu: học viên gọi, GV B gọi lớp 1, GV bị khoá gọi lớp của mình, và admin gọi thành công.
2. `student_goal_set`: biên 10 và 990 hợp lệ chưa được khẳng định (mới chỉ thử 995 bị chặn).
3. `assignment_create_many`: 50 lớp được nhận, 51 lớp bị 22023 (mới kiểm mảng rỗng và NULL).
4. Sổ từ (`assignment_outcome`, nhánh vocab_book): chỉ có ca `pending`. Thiếu ca `done` với `words_learned = N` sau lúc giao, và nhánh dự phòng "học hết sổ khi số từ còn lại ít hơn `new_words`".
5. `assignment_detail`: chỉ kiểm `class_ended = false` và `target_hidden = false`. Thiếu ca `class_ended = true` và `target_hidden = true`.
6. `assignment_progress`: thiếu ca bài của đề ẩn (trạng thái output), ca admin thành công, và ca đề chưa có lượt nộp nào (`pending`).
7. `class_unfinished`: so sánh với `assignment_outcome` chỉ một chiều, và dùng hằng số 7 cứng. Nên kiểm hai chiều (mọi cặp chưa xong đều có trong `assignment_outcome` là chưa hoàn thành, và ngược lại).
8. `students_active_days`: chỉ kiểm nguồn `practice_attempts` và `vocab_review_events`. Chưa có ca cho `dictation_attempts`, `study_answers`, `study_checks` trong suite này (có thể nằm ở suite khác, chưa kiểm).
9. `student_profile_header`: thiếu ca GV lớp khác đọc được học viên (42501).
10. Không có test tự động cho: xuất Excel, chọn cột (localStorage), thẻ bài giao, trang kết quả, route `:classId/assignments/:assignmentId`, giao lại / nhân bản. Mục "Kiểm trên trình duyệt" trong phase vẫn để trống.
11. Tiêu chí hiệu năng "quá 300 ms thì tính gộp theo tập": chưa đo.
12. `test:class-results:remote` chưa chạy (ngoài phạm vi).

## Concerns và việc chưa rõ

- Test cô lập: `test:xlsx-update` và `verify:dictation-fn` dựa trên trạng thái toàn cục nên không chạy song song được. Nên chạy các suite này tuần tự, hoặc đổi sang đếm theo dữ liệu của chính test.
- Kết quả đúng với working tree hiện tại (50 file chưa commit), không phải một commit.
- Lần khởi chạy runner đầu tiên chết ngay khi bắt đầu, không sinh kết quả. Đã chạy lại từ đầu; không dùng dữ liệu của lần đó.
- Chưa rõ: cảnh báo chunk > 500 kB và 3 cảnh báo lint trong `ui/` và `breadcrumb-label-context.tsx` có sẵn trên main hay không (chưa đối chiếu với HEAD).

## Bảng từng lệnh

Cột: lệnh, exit code, số phép thử pass (`-` nếu script chỉ in dòng tóm tắt không có số), thời gian. Các lệnh chạy lại được ghi ở mục dưới bảng.

| Lệnh | Exit | Pass | Thời gian |
|---|---|---|---|
| `npx tsc -b` | 0 | - | 5s |
| `npm run build` | 0 | - | 12s |
| `npm run verify:student-bundle` | 0 | - | 11s |
| `npm run lint` | 0 | - | 4s |
| `npm run test:schema` | 0 | 37/37 | 2s |
| `npm run test:rls-teacher` | 0 | 13/13 | 1s |
| `npm run test:user-roles` | 0 | 41/41 | 2s |
| `npm run test:student-accounts` | 0 | 12/12 | 1s |
| `npm run test:classes` | 0 | 34/34 | 1s |
| `npm run test:class-stats` | 0 | 52/52 | 2s |
| `npm run test:class-overview` | 0 | 36/36 | 2s |
| `npm run test:class-results` | 0 | 57/57 | 1s |
| `npm run test:assignments` | 0 | 89/89 | 2s |
| `npm run test:teacher-notes` | 0 | 32/32 | 1s |
| `npm run test:admin-list-users` | 0 | 15/15 | 2s |
| `npm run test:admin-overview` | 0 | 48/48 | 1s |
| `npm run test:admin-people` | 0 | 37/37 | 2s |
| `npm run test:student-detail` | 0 | - | 1s |
| `npm run test:student-vocab` | 0 | - | 2s |
| `npm run test:student-notes` | 0 | - | 1s |
| `npm run test:admin-activity` | 0 | 27/27 | 2s |
| `npm run test:exam-review` | 0 | 8/8 | 1s |
| `npm run test:practice-dashboard` | 0 | 39/39 | 2s |
| `npm run test:import-atomicity` | 0 | 23/23 | 1s |
| `npm run test:edit-exam-group` | 0 | 30/30 | 2s |
| `npm run test:xlsx-update` | 3 | - (FAIL) | 1s |
| `npm run test:practice` | 0 | 94/94 | 2s |
| `npm run test:hub-page` | 0 | 34/34 | 1s |
| `npm run test:dictation` | 0 | 23/23 | 1s |
| `npm run test:student-activity` | 0 | 36/36 | 1s |
| `npm run test:vocab` | 0 | 37/37 | 2s |
| `npm run test:vocab-stats` | 0 | 9/9 | 1s |
| `npm run test:vocab-books` | 0 | 95/95 | 1s |
| `npm run test:exam-detail-stats` | 0 | 17/17 | 2s |
| `npm run test:dictation-segments` | 0 | 22/22 | 1s |
| `npm run test:dictation-exam-progress` | 0 | 11/11 | 1s |
| `npm run test:study-mode` | 0 | 51/51 | 2s |
| `npm run test:student-home-progress` | 0 | 14/14 | 1s |
| `npm run verify:client-key` | 0 | - | 1s |
| `npm run verify:auth-helpers` | 0 | - | 0s |
| `npm run verify:action-contract` | 0 | - | 0s |
| `npm run verify:row-cap` | 0 | - | 1s |
| `npm run verify:timer-math` | 0 | - | 0s |
| `npm run verify:listening-timeline` | 0 | - | 0s |
| `npm run verify:exam-validator` | 0 | - | 1s |
| `npm run verify:xlsx-update-logic` | 0 | - | 0s |
| `npm run verify:xlsx-comment-strip` | 0 | - | 1s |
| `npm run verify:audio-cut` | 0 | - | 5s |
| `npm run verify:browser-audio-cut` | 0 | - | 1s |
| `npm run verify:pdf-cutter` | 0 | - | 1s |
| `npm run verify:dictation-blanks` | 0 | - | 0s |
| `npm run verify:score-conversion` | 0 | - | 0s |
| `npm run verify:edit-dirty-state` | 0 | - | 1s |
| `npm run verify:student-parse` | 0 | - | 0s |
| `npm run verify:dark-mode-isolation` | 0 | - | 0s |
| `npm run verify:breadcrumbs` | 0 | - | 1s |
| `npm run verify:class-teaching-hints` | 0 | - | 0s |
| `npm run verify:table-params` | 0 | - | 1s |
| `npm run verify:vocab-text` | 0 | - | 0s |
| `npm run verify:vocab-book-parse` | 0 | - | 1s |
| `npm run verify:teacher-notebook` | 0 | - | 0s |
| `npm run verify:calendar-weeks` | 0 | - | 0s |
| `npm run verify:practice-fn` | 0 | - | 5s |
| `npm run verify:practice-history` | 0 | - | 3s |
| `npm run verify:practice-flow` | 0 | - | 3s |
| `npm run verify:exam-detail-stats` | 0 | - | 2s |
| `npm run verify:assignments` | 0 | - | 8s |
| `npm run verify:dictation-segments` | 0 | - | 4s |
| `npm run verify:practice-scope` | 0 | - | 3s |
| `npm run verify:dictation-fn` | 1 | - (FAIL) | 4s |
| `npm run verify:dictation-submit` | 0 | - | 2s |
| `npm run verify:practice-study` | 0 | - | 3s |
| `npm run verify:wrong-questions` | 0 | - | 2s |
| `npm run verify:teacher-attempt-detail` | 0 | - | 3s |
| `npm run verify:vocab-fn` | 0 | - | 4s |
| `npm run verify:vocab-deck-fn` | 0 | - | 3s |
| `npm run verify:vocab-review-fn` | 0 | - | 2s |
| `npm run verify:vocab-books-fn` | 0 | - | 6s |
| `npm run verify:vocab-book-study-fn` | 0 | - | 5s |
| `npm run verify:rls` | 0 | - | 1s |
| `npm run verify:role-matrix` | 0 | - | 5s |
| `npm run verify:manage-users` | 0 | - | 5s |
| `npm run verify:bulk-move-students` | 0 | - | 2s |
| `npm run verify:remove-from-class` | 0 | - | 2s |
| `npm run verify:lockdown` | 0 | - | 1s |
| `npm run verify:exam-import` | 0 | - | 9s |
| `npm run verify:import-cleanup` | 0 | - | 7s |
| `npm run verify:import-exam-web` | 0 | - | 3s |
| `npm run verify:edit-exam` | 0 | - | 3s |
| `npm run verify:edit-exam-xlsx` | 0 | - | 5s |
| `npm run verify:delete-exam` | 0 | - | 15s |
| `npm run verify:score-conversion-page` | 0 | - | 2s |
| `npm run verify:media-private` | 0 | - | 1s |

Chạy lại (một mình, tuần tự). Thời gian không đo lại; exit code lần chạy riêng của 3 lặp `test:class-results` không ghi nhận (log có dòng ✓ 57/57):

| Lệnh | Exit | Pass | Thời gian |
|---|---|---|---|
| `npm run test:xlsx-update` (lần 2) | 0 | 29/29 | không đo |
| `npm run verify:dictation-fn` (lần 2) | 0 | pass (không đếm số) | không đo |
| `npm run test:class-results` (lặp 1) | không ghi | 57/57 | không đo |
| `npm run test:class-results` (lặp 2) | không ghi | 57/57 | không đo |
| `npm run test:class-results` (lặp 3) | không ghi | 57/57 | không đo |

Ghi chú: `test:class-results` đã có trong `verify:all` của working tree (đã kiểm). `verify:all:remote` có mục `test:class-results:remote`, chưa chạy.


## Final run (code sau review fix + SQL bổ sung)

Status: DONE_WITH_CONCERNS. Tổng 94 lệnh (tsc 1, lint 1, build 1, verify:student-bundle 2 lần, test:* 33, verify:* 55, xlsx-update và dictation-fn chạy riêng 1 lần mỗi lệnh). Lỗi: 0 (exit khác 0 = 0). Chạy local, không :remote, không db:reset.

Cách chạy: 3 chuỗi song song (SQL test:* tuần tự; verify:* tuần tự; tsc/lint/build/student-bundle tuần tự) rồi `test:xlsx-update` và `verify:dictation-fn` chạy một mình. Thời điểm: runner không ghi timestamp từng lệnh; cả đợt chạy 2026-12-30 khoảng 02:20Z–02:21Z (ISO từng lệnh không có sẵn, không bịa).

Kết quả chính: tsc exit 0 · lint exit 0, 0 error, 6 warning (trước là 8) · build exit 0, built 5.70s, cảnh báo chunk > 500 kB · verify:student-bundle exit 0 · test:class-results 75/75 exit 0 · test:xlsx-update 29/29 exit 0 · verify:dictation-fn exit 0.

Lưu ý: chuỗi đầu tiên hỏng do đường dẫn danh sách lệnh là tương đối (script cd sang repo trước khi đọc). Đã chạy lại với đường dẫn tuyệt đối; kết quả dưới là từ lần chạy đó. Không có lệnh nào fail, không có rerun.

### Bảng lệnh (từ results.tsv thật)

| Lệnh | Exit | Pass | Thời gian (s) | Chuỗi | Tóm tắt |
|---|---|---|---|---|---|
| `npx tsc -b` | 0 | - | 5 | final-build |  |
| `npm run lint` | 0 | - | 3 | final-build |  |
| `npm run build` | 0 | - | 11 | final-build | ✓ built in 5.70s |
| `npm run verify:student-bundle` | 0 | - | 12 | final-build | ✓ TanStack Query không vào bundle trang học sinh |
| `npm run test:schema` | 0 | 37/37 | 1 | final-sql | ✓ 37/37 bất biến đúng |
| `npm run test:rls-teacher` | 0 | 13/13 | 1 | final-sql | ✓ 13/13 policy GV đúng |
| `npm run test:user-roles` | 0 | 41/41 | 1 | final-sql | ✓ 41/41 phép thử role đúng |
| `npm run test:student-accounts` | 0 | 12/12 | 1 | final-sql | ✓ 12/12 phép thử tài khoản học viên đúng |
| `npm run test:classes` | 0 | 34/34 | 2 | final-sql | ✓ 34/34 phép thử lớp học đúng |
| `npm run test:class-stats` | 0 | 52/52 | 1 | final-sql | ✓ 52/52 phép thử thống kê theo lớp đúng |
| `npm run test:class-overview` | 0 | 36/36 | 2 | final-sql | ✓ 36/36 phép thử tổng quan lớp đúng |
| `npm run test:class-results` | 0 | 75/75 | 1 | final-sql | ✓ 75/75 phép thử tiến độ và kết quả bài giao đúng |
| `npm run test:assignments` | 0 | 89/89 | 2 | final-sql | ✓ 89/89 phép thử giao bài đúng |
| `npm run test:teacher-notes` | 0 | 32/32 | 1 | final-sql | ✓ 32/32 phép thử ghi chú giáo viên đúng |
| `npm run test:admin-list-users` | 0 | 15/15 | 2 | final-sql | ✓ 15/15 phép thử admin_list_users đúng |
| `npm run test:admin-overview` | 0 | 48/48 | 1 | final-sql | ✓ 48/48 phép thử admin_overview + admin_people_page đúng |
| `npm run test:admin-people` | 0 | 37/37 | 2 | final-sql | ✓ 37/37 phép thử admin_people_list + admin_people_counts đúng |
| `npm run test:student-detail` | 0 | - | 1 | final-sql | PASS  chuyển lớp: chỉ còn bài của lớp mới |
| `npm run test:student-vocab` | 0 | - | 2 | final-sql | PASS  anon không gọi được student_activity_calendar |
| `npm run test:student-notes` | 0 | - | 1 | final-sql | PASS  anon không đọc được bảng ghi chú |
| `npm run test:admin-activity` | 0 | 27/27 | 2 | final-sql | ✓ 27/27 phép thử admin_learning_activity đúng |
| `npm run test:exam-review` | 0 | 8/8 | 2 | final-sql | ✓ 8/8 phép thử đề cần kiểm tra đúng |
| `npm run test:practice-dashboard` | 0 | 39/39 | 1 | final-sql | ✓ 39/39 phép thử dashboard luyện tập đúng |
| `npm run test:import-atomicity` | 0 | 23/23 | 2 | final-sql | ✓ 23/23 phép thử atomicity đúng |
| `npm run test:edit-exam-group` | 0 | 30/30 | 2 | final-sql | ✓ 30/30 phép thử sửa đề đúng |
| `npm run test:practice` | 0 | 94/94 | 1 | final-sql | ✓ 94/94 phép thử chế độ luyện tập đúng |
| `npm run test:hub-page` | 0 | 34/34 | 1 | final-sql | ✓ 34/34 phép thử tags/exam_tags/practice_hub_page đúng |
| `npm run test:dictation` | 0 | 23/23 | 2 | final-sql | ✓ 23/23 phép thử dictation_attempts đúng |
| `npm run test:student-activity` | 0 | 36/36 | 1 | final-sql | ✓ 36/36 phép thử hoạt động học sinh (GV) đúng |
| `npm run test:vocab` | 0 | 37/37 | 1 | final-sql | ✓ 37/37 phép thử vocab_cards/vocab_decks đúng |
| `npm run test:vocab-stats` | 0 | 9/9 | 1 | final-sql | ✓ 9/9 phép thử vocab-stats đúng |
| `npm run test:vocab-books` | 0 | 95/95 | 1 | final-sql | ✓ 95/95 phép thử sổ từ dùng chung đúng |
| `npm run test:exam-detail-stats` | 0 | 17/17 | 1 | final-sql | ✓ 17/17 phép thử thống kê Part + đề trước/sau đúng |
| `npm run test:dictation-segments` | 0 | 22/22 | 2 | final-sql | ✓ 22/22 phép thử dictation_segments_page đúng |
| `npm run test:dictation-exam-progress` | 0 | 11/11 | 1 | final-sql | ✓ 11/11 phép thử dictation_exam_progress đúng |
| `npm run test:study-mode` | 0 | 51/51 | 1 | final-sql | ✓ 51/51 phép thử study-mode đúng |
| `npm run test:student-home-progress` | 0 | 14/14 | 1 | final-sql | ✓ 14/14 phép thử student-home-progress đúng |
| `npm run verify:client-key` | 0 | - | 0 | final-tsx | ✓ 8 case + call site + src/ sạch env media |
| `npm run verify:auth-helpers` | 0 | - | 0 | final-tsx | ✓ hàm phụ đăng nhập đúng |
| `npm run verify:action-contract` | 0 | - | 1 | final-tsx | ✓ hợp đồng action client ↔ Edge Function khớp |
| `npm run verify:row-cap` | 0 | - | 0 | final-tsx | ✓ không truy vấn nào chạm trần 1000 hàng của PostgREST |
| `npm run verify:timer-math` | 0 | - | 0 | final-tsx | ✓ toàn bộ phép thử timer-math đúng |
| `npm run verify:listening-timeline` | 0 | - | 0 | final-tsx | ✓ listening-timeline đúng |
| `npm run verify:exam-validator` | 0 | - | 0 | final-tsx | ✓ 29 case validator đúng |
| `npm run verify:xlsx-update-logic` | 0 | - | 0 | final-tsx | ✓ logic cập nhật đề từ excel đúng |
| `npm run verify:xlsx-comment-strip` | 0 | - | 1 | final-tsx | ✓ gỡ comment .xlsx đúng |
| `npm run verify:audio-cut` | 0 | - | 5 | final-tsx | ✓ cắt audio Listening đúng |
| `npm run verify:browser-audio-cut` | 0 | - | 1 | final-tsx | ✓ cắt băng phía browser đúng |
| `npm run verify:pdf-cutter` | 0 | - | 1 | final-tsx | ✓ lõi cắt PDF đúng |
| `npm run verify:dictation-blanks` | 0 | - | 0 | final-tsx | ✓ lõi đục lỗ transcript đúng |
| `npm run verify:score-conversion` | 0 | - | 0 | final-tsx | ✓ validator bảng quy đổi điểm đúng |
| `npm run verify:edit-dirty-state` | 0 | - | 1 | final-tsx | ✓ luật dirty-state đúng |
| `npm run verify:student-parse` | 0 | - | 0 | final-tsx | ✓ parse-student-lines đúng |
| `npm run verify:student-bundle` | 0 | - | 12 | final-tsx | ✓ TanStack Query không vào bundle trang học sinh |
| `npm run verify:dark-mode-isolation` | 0 | - | 0 | final-tsx | ✓ dark/light mode đồng bộ đúng giữa CSS, theme-init.js và store |
| `npm run verify:breadcrumbs` | 0 | - | 0 | final-tsx | ✓ bảng route → breadcrumb khớp cấu hình thật |
| `npm run verify:class-teaching-hints` | 0 | - | 1 | final-tsx | ✓ hàm thuần của tổng quan lớp đúng |
| `npm run verify:table-params` | 0 | - | 0 | final-tsx | ✓ trạng thái bảng trên URL đúng |
| `npm run verify:vocab-text` | 0 | - | 0 | final-tsx | ✓ chuẩn hoá sổ từ đúng |
| `npm run verify:vocab-book-parse` | 0 | - | 1 | final-tsx | ✓ đọc và kiểm tra file sổ từ vựng đúng |
| `npm run verify:teacher-notebook` | 0 | - | 0 | final-tsx | ✓ Sổ ghi chú: chữ thuần và hàng đợi lưu |
| `npm run verify:calendar-weeks` | 0 | - | 1 | final-tsx | ✓ calendar-weeks đúng — xếp ô, tháng, mức màu, phím |
| `npm run verify:practice-fn` | 0 | - | 5 | final-tsx | ✓ 4 Edge Function luyện tập + practice-exam đúng |
| `npm run verify:practice-history` | 0 | - | 3 | final-tsx | ✓ practice-history đúng — list/detail an toàn, score một nguồn duy nhất |
| `npm run verify:practice-flow` | 0 | - | 2 | final-tsx | ✓ luồng luyện tập đúng từ đầu tới cuối |
| `npm run verify:exam-detail-stats` | 0 | - | 2 | final-tsx | ✓ part-stats + neighbors đúng — mẫu số theo phạm vi lượt, studentId từ token |
| `npm run verify:assignments` | 0 | - | 7 | final-tsx | ✓ giao bài đúng (RPC + student-home) |
| `npm run verify:dictation-segments` | 0 | - | 3 | final-tsx | ✓ dictation-segments đúng — chỉ đọc, không lộ transcript, đề ẩn bị loại |
| `npm run verify:practice-scope` | 0 | - | 3 | final-tsx | ✓ luyện tập lọc ĐÚNG phạm vi part ở cả 7 part + scope=full |
| `npm run verify:dictation-submit` | 0 | - | 2 | final-tsx | ✓ dictation-submit + dictation-history đúng |
| `npm run verify:practice-study` | 0 | - | 2 | final-tsx | ✓ practice-study đúng — payload sạch, đáp án chỉ ở check, 403 gộp, đề ẩn chặn mọi action |
| `npm run verify:wrong-questions` | 0 | - | 2 | final-tsx | ✓ practice-exam wrong đúng — chấm lại theo đáp án hiện tại, mới nhất thắng, đề ẩn 404 |
| `npm run verify:teacher-attempt-detail` | 0 | - | 2 | final-tsx | ✓ teacher-attempt-detail đúng (sở hữu HS + gộp 403 + payload đầy đủ) |
| `npm run verify:vocab-fn` | 0 | - | 4 | final-tsx | ✓ function vocab (thẻ) đúng — cổng, chuẩn hoá, sở hữu, phân trang |
| `npm run verify:vocab-deck-fn` | 0 | - | 3 | final-tsx | ✓ function vocab (bộ từ) đúng — sở hữu bộ, chuyển/xoá bộ giữ lịch, trần race-safe |
| `npm run verify:vocab-review-fn` | 0 | - | 2 | final-tsx | ✓ function vocab (ôn FSRS) đúng — due lọc bộ, review chống chấm đúp, ô trang chủ |
| `npm run verify:vocab-books-fn` | 0 | - | 7 | final-tsx | ✓ function vocab-books đúng |
| `npm run verify:vocab-book-study-fn` | 0 | - | 4 | final-tsx | ✓ học từ trong sổ dùng chung đúng — tiến độ riêng, một lần chấm, thẻ sổ chỉ đọc |
| `npm run verify:rls` | 0 | - | 2 | final-tsx | ✓ toàn bộ phép thử RLS đúng |
| `npm run verify:role-matrix` | 0 | - | 4 | final-tsx | ✓ ma trận quyền theo role đúng |
| `npm run verify:manage-users` | 0 | - | 5 | final-tsx | ✓ manage-users đúng |
| `npm run verify:bulk-move-students` | 0 | - | 2 | final-tsx | ✓ move-students đúng |
| `npm run verify:remove-from-class` | 0 | - | 3 | final-tsx | ✓ remove-from-class đúng |
| `npm run verify:lockdown` | 0 | - | 0 | final-tsx | ✓ anon bị khoá đúng mức trên LOCAL |
| `npm run verify:exam-import` | 0 | - | 10 | final-tsx | ✓ luồng nhập đề end-to-end đúng |
| `npm run verify:import-cleanup` | 0 | - | 6 | final-tsx | ✓ atomicity phía Storage đúng |
| `npm run verify:import-exam-web` | 0 | - | 4 | final-tsx | ✓ import-exam qua web đúng |
| `npm run verify:edit-exam` | 0 | - | 3 | final-tsx | ✓ edit-exam đúng |
| `npm run verify:edit-exam-xlsx` | 0 | - | 5 | final-tsx | ✓ edit-exam xlsx update đúng |
| `npm run verify:delete-exam` | 0 | - | 16 | final-tsx | ✓ delete-exam đúng (CLI + Edge Function) |
| `npm run verify:score-conversion-page` | 0 | - | 1 | final-tsx | ✓ score-conversion: xem và sửa bảng quy đổi đúng |
| `npm run verify:media-private` | 0 | - | 2 | final-tsx | ✓ bucket local private, ký PUT/GET đúng |
| `npm run test:xlsx-update` | 0 | 29/29 | 1 | final-alone | ✓ 29/29 phép thử cập nhật nội dung đề đúng |
| `npm run verify:dictation-fn` | 0 | - | 3 | final-alone | ✓ dictation-start đúng — chỉ đọc, không lộ correct_answer/explanation |

### Coverage gap cũ (kiểm bằng grep trên file SQL 272 dòng)

- Đã đóng: 1 class_progress denial (GV khác, GV bị khoá, học viên) + admin positive; 2 boundary 990 (và 10); 3 giới hạn 50/51 lớp; 5 class_ended/target_hidden; 6 assignment_progress admin và hidden; 7 class_unfinished parity hai chiều (không còn 12-5 hard-code); 8 nguồn dictation/study_checks; 9 student_profile_header denial.
- Chưa xác nhận đủ: 4 vocab-book nhánh `done` và fallback nguyên sổ (grep thấy có tham chiếu nhưng chưa rõ assert đúng nhánh); exam `pending` không có lượt nộp.
- Vẫn mở: 10 UI/Excel/cột/route/reassign (không có test tự động); 11 hiệu năng 300 ms không đo; 12 test:class-results:remote không chạy (ngoài phạm vi).

### Câu hỏi chưa giải quyết
- Lint 6 warning và cảnh báo chunk có sẵn trên main không? chưa đối chiếu.
- Timestamp từng lệnh không được ghi; cần runner ghi nếu evidence cần ISO từng lệnh.
- Vocab-book `done` và fallback: cần xác nhận assert nhánh nào trong SQL.
