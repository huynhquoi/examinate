# Phase 07 — Backend chế độ Luyện tập, Câu sai, đếm ghi chú (F1, G3, G5, G6)

## Context Links
- [plan.md](plan.md) "Decisions đợt 2/3" · CLAUDE.md §2 #2/#7/#8, §4, §6 (ký media một lần), §8 (cổng đáp án)
- Khuôn: `supabase/functions/practice-start/index.ts` (gate + `signMediaPaths` + `assertNoSecretsInPayload`),
  `practice-submit/index.ts` (kiểm sở hữu trong TS → `rejectIdentity()`), `vocab/index.ts` (bảng `HANDLERS`),
  `practice-exam/answers-action.ts` (payload đáp án CHỦ ĐÍCH), `_shared/exam-payload.ts` (`fetchExamForClient/Review`)
- Bảng mẫu deny-all: `20260927090000_dictation_attempts.sql`; `practice_answers` chỉ có câu ĐÃ trả lời (phase 03)
- Guard: `scripts/verify-rls.ts` (DENIED_TABLES), `supabase/tests/schema-invariants.sql` (10 bảng deny-all),
  `supabase/functions/delete-exam/index.ts` (đếm lượt trước khi xoá), `scripts/verify-delete-exam.ts`

## Overview
- Priority P1 · Done 2026-12-24 (chưa commit) · 8h · phụ thuộc 01–05 đã commit · song song 06 · phase 08/09/10 chờ phase này.
- 3 bảng + 6 RPC (migration `20261224120000_study_mode.sql`), function MỚI `practice-study` (start/check/progress/reset),
  `practice-history` list thêm `studySessions`, `practice-exam` action `wrong`, `vocab` action `exam-counts` + lọc
  `examId` ở `list`, `delete-exam` chặn khi có phiên Luyện tập. Test SQL + e2e.

## Key Insights
- Câu "đã làm" ở mức CÂU, xuyên phiên (F1) → `study_answers` PK `(student_id, question_id)`, upsert. Lịch sử cần PHIÊN
  (G6) → `study_sessions` giữ snapshot `done/correct/total`: "Làm lại từ đầu" xoá đáp án nhưng phiên cũ vẫn kể đúng
  "3/6 câu" trong lịch sử. Mọi phiên MỞ của (em, đề) được đếm lại sau mỗi lần Kiểm tra → card/panel không lệch.
- Tiến độ/streak/thời gian cần SỰ KIỆN không bị xoá khi làm lại → `study_checks` append-only (1 hàng/lần Kiểm tra,
  kèm `seconds` client đo, server kẹp [0, 900] — chỉ hiển thị, như `duration_seconds` §7). Phase 09 đọc bảng này.
- Nhóm là đơn vị chấm: Kiểm tra phải có đáp án cho ĐỦ câu của nhóm → nhóm luôn "xong hết" hoặc "chưa" → client bỏ qua
  nhóm đã xong, không có nhóm dở một nửa.
- Chấm trong SQL (khuôn `grade_practice_attempt`), một round-trip, atomic: upsert + log + đếm lại phiên.
- Gate `is_disabled` cho MỌI action `practice-study` ở tầng dispatch (kể cả `reset`): cả function là bề mặt luyện MỚI;
  reset đề ẩn không có đường UI → một cổng duy nhất, ít chỗ sai (planner chốt).
- `wrong` gate `is_disabled` (planner chốt): nằm trên trang đề (layout đã gate), hiện NỘI DUNG HIỆN TẠI của đề (đáp án,
  giải thích, transcript) như tab Đáp án; xem lại từng lượt đã nộp vẫn đi `/history` (§8 không đổi).
- `study_sessions.exam_id` RESTRICT (như `practice_attempts`/`dictation_attempts`: lịch sử đi theo đề) → `delete-exam`
  phải đếm `study_sessions`, không thì xoá đề 500 vì FK.
- Mã lỗi: TÁI DÙNG `PRACTICE_CLOSED` (403) / `BAD_SCOPE` (400) — KHÔNG sửa `_shared/practice-errors.ts`.

## Requirements
**Migration** (bảng: RLS bật, KHÔNG policy, `grant … to service_role`; RPC: `security definer set search_path = ''`,
revoke public/anon/authenticated, grant service_role):
```sql
study_sessions(id uuid pk, student_id → students cascade, exam_id → exams RESTRICT, parts integer[] not null
  (check: không rỗng, phần tử 1..7), total_count, done_count, correct_count int not null, created_at, last_activity_at
  timestamptz not null default now(), closed_at timestamptz)
  unique (student_id, exam_id, parts) where closed_at is null;  index (student_id, last_activity_at desc)
study_answers(student_id → students cascade, question_id → questions cascade, selected text check in A-D,
  is_correct boolean not null, answered_at timestamptz not null default now(), primary key (student_id, question_id))
study_checks(id, student_id cascade, session_id → study_sessions cascade, exam_id, group_id → question_groups cascade,
  part smallint, question_count, correct_count, seconds int check 0..900, checked_at default now());
  index (student_id, checked_at)
study_start_session(p_student, p_exam, p_parts) → (session_id, total, done, all_done)
  -- PRACTICE_CLOSED nếu đề ẩn/không có; BAD_SCOPE nếu part ngoài đề; parts sort+distinct.
  -- done = total → all_done, KHÔNG insert. Ngược lại insert … on conflict (partial unique) do update last_activity_at.
study_check_group(p_student, p_session, p_group, p_answers jsonb, p_seconds) → jsonb
  -- phiên của em + mở + đề hiện; nhóm thuộc đề, part ∈ parts; khoá answers = ĐÚNG tập câu của nhóm, giá trị hợp lệ
  -- theo part (Part 2 A–C) → upsert study_answers, insert study_checks, đếm lại mọi phiên mở của (em, đề)
  -- → {questions:[{id,selected,is_correct,correct_answer,explanation}], transcript, session:{done,total,correct}}
study_progress(p_student, p_exam) → (part, done, total)   -- part của đề, total từ questions
study_reset_parts(p_student, p_exam, p_parts) → int       -- xoá study_answers các part; đóng (closed_at) phiên mở
                                                          -- có parts && p_parts; KHÔNG đụng study_checks
student_wrong_questions(p_student, p_exam) → (question_id, selected, answered_at)
  -- mới nhất mỗi câu trên: practice_answers ⋈ lượt ĐÃ nộp (mốc submitted_at) ∪ study_answers (answered_at);
  -- CHẤM LẠI theo đáp án HIỆN TẠI (user chốt 2026-12-24): giữ hàng selected <> questions.correct_answer, KHÔNG dùng
  -- is_correct đã lưu (GV sửa đáp án qua Excel → câu tự rời danh sách). Câu bỏ trống không có hàng → không tính.
vocab_exam_counts(p_student) → (exam_id, count)           -- group by, exam_id not null
```
**Function `practice-study`** (POST, `body.action`, `[functions.practice-study] verify_jwt = false`): `resolveIdentity`
→ 403; `examId` UUID → 400; đề ẩn → 403 `practice_closed`.
- `start {examId, parts}` → `{ session: {id, parts, totalCount, doneCount} | null, allDone, exam:{id,title}, groups,
  questions }` — CHỈ nhóm CÒN câu chưa làm; cột an toàn (`fetchExamForClient` + `filterToParts`); ký media của các
  nhóm đó MỘT lần (`signMediaPaths`, TTL 3h) → `image_path`/`audio_path`; GỌI `assertNoSecretsInPayload`.
- `check {examId, sessionId, groupId, answers, elapsedSeconds?}` — đọc phiên trong TS: không có/của em khác/khác đề →
  `rejectIdentity()` (NEVER #7); answers object ≤ 10 khoá UUID; trả payload RPC (comment một dòng: CHỦ ĐÍCH chứa đáp án,
  không gọi `assertNoSecretsInPayload`).
- `progress {examId}` → `{parts:[{part,done,total}]}`; `reset {examId, parts}` → `{deleted, parts:[…]}` (tiến độ mới).
**`practice-history` list**: thêm `studySessions` (≤ 200, `last_activity_at desc`, kèm `exam_title`, lọc `examId` nếu
có, KHÔNG lọc `is_disabled` — luật lịch sử). **`practice-exam` action `wrong {examId}`** (gate sẵn có): RPC →
`fetchExamForReview` lọc câu sai + nhóm chứa chúng, ký media nhóm đó, trả `{groups, questions}` theo shape
`ReviewGroup/ReviewQuestion` (`selected`, `isCorrect:false`). **`vocab`**: `exam-counts` → `{counts:[{examId,count}]}`;
`list` nhận `examId?` (UUID) lọc thêm. **`delete-exam`**: đếm `study_sessions` → 409 như lượt luyện tập.

## Architecture
```
practice-study ─ dispatch: identity → examId → exams.is_disabled=false ─┬ start  → rpc study_start_session + fetchExamForClient + sign
                                                                        ├ check  → đọc phiên (TS) → rpc study_check_group
                                                                        ├ progress → rpc study_progress
                                                                        └ reset  → rpc study_reset_parts + study_progress
practice-history list ─▶ practice_attempts ∪ study_sessions(+title)      practice-exam wrong ─▶ rpc student_wrong_questions
vocab exam-counts ─▶ rpc vocab_exam_counts                               delete-exam ─▶ count study_sessions
```

## Related Code Files (sở hữu)
**Tạo:** `supabase/migrations/20261224120000_study_mode.sql` · `supabase/functions/practice-study/{index,start-action,
check-action,progress-action,study-input}.ts` · `supabase/functions/practice-exam/wrong-action.ts` ·
`supabase/functions/vocab/exam-counts-action.ts` · `supabase/tests/study-mode.sql` · `scripts/verify-practice-study-fn.ts`
· `scripts/verify-wrong-questions-fn.ts` · `scripts/lib/study-fixtures.ts`
**Sửa:** `supabase/config.toml` · `supabase/functions/practice-history/list-action.ts` · `practice-exam/index.ts` ·
`vocab/{index,list-action}.ts` (+`vocab-input.ts` nếu cần) · `delete-exam/index.ts` · `scripts/verify-rls.ts` ·
`supabase/tests/schema-invariants.sql` · `scripts/verify-practice-history-fn.ts` · `scripts/verify-vocab-fn.ts` ·
`scripts/verify-delete-exam.ts`
**Không đụng:** `src/**`, `_shared/practice-errors.ts`, `package.json`, `CLAUDE.md`, `docs/` (10), `verify-action-contract.ts` (08).

## Implementation Steps
1. Migration + `npx supabase migration up` (KHÔNG `db:reset`). `study-mode.sql` (transaction + rollback, đề mini qua
   `import_exam`, `created_at '2100-…'`): start tạo/tái dùng phiên, parts sai/đề ẩn → lỗi đúng mã; check thiếu câu/thừa
   câu/option D ở Part 2/nhóm ngoài parts → BAD_SCOPE; chấm đúng; check lại cùng nhóm ghi đè; phiên mở khác cùng đề
   được đếm lại; all_done không insert; reset chỉ xoá part chọn + đóng phiên giao + giữ snapshot + giữ `study_checks`;
   seconds kẹp; wrong: mới nhất thắng giữa Thi thử/Luyện tập, sửa đúng → biến mất, lượt chưa nộp không tính, em khác
   không thấy; vocab_exam_counts; anon/authenticated không execute; schema-invariants 13 bảng deny-all.
2. `practice-study/*` + config; `deno check`/`deno lint`; `npx supabase functions serve`.
3. `verify-practice-study-fn.ts`: token rác 403; examId/parts/answers sai 400; đề ẩn → 403 ở cả 4 action; payload
   start KHÔNG chứa `correct_answer`/`explanation`/`transcript` (đối chứng dương: check có); check trả đáp án CHỈ của
   nhóm vừa kiểm; `studentId` trong body bị bỏ qua; sessionId của em khác → 403; reset không đụng hàng của em khác; start
   lại sau check không trả nhóm đã xong; không ghi `practice_attempts`/`practice_answers` (đếm trước/sau).
4. `wrong-action.ts` + `verify-wrong-questions-fn.ts` (đáp án sai Thi thử → có; Luyện tập trả đúng sau đó → mất; đề ẩn →
   404 `exam_unavailable` như các action khác của `practice-exam`; chỉ nhóm chứa câu sai). History list `studySessions` (đề ẩn vẫn liệt kê) trong `verify-practice-history-fn`;
   `exam-counts` + `list examId` trong `verify-vocab-fn`; `delete-exam` 409 khi có phiên trong `verify-delete-exam`.
5. `npx tsx scripts/verify-rls.ts`; `bash scripts/run-sql-tests.sh local supabase/tests/{study-mode,schema-invariants}.sql`.
6. Commit `feat: backend chế độ luyện tập, câu sai và đếm ghi chú theo đề`.

## Todo List
- [x] Từ review đợt 1: `practice-exam/detail-action.ts` lỗi RPC neighbors → log + `{prev:null,next:null}` (không 500); `practice-hub` lỗi RPC `practice_hub_tags` → log + trả tags không `examCount` (frontend đã xử lý thiếu examCount)
- [x] Migration 3 bảng + 6 RPC + test SQL xanh
- [x] Function `practice-study` + config + e2e xanh
- [x] `practice-exam wrong`, history `studySessions`, vocab `exam-counts`/lọc, delete-exam + e2e
- [x] verify-rls, schema-invariants, deno check/lint

## Success Criteria (study-context)
- Chấm server-side; đáp án/giải thích/transcript chỉ về qua `check` của đúng nhóm và `wrong`; payload `start` sạch.
- Luyện tập KHÔNG ghi `practice_attempts/answers` → không vào H3 part-stats, "Điểm cao nhất", trang GV.
- studentId chỉ từ token; đề ẩn chặn mọi action `practice-study` + `wrong`; `studySessions` theo luật lịch sử.

## Risk Assessment
| Rủi ro | K/T | Giảm thiểu |
|---|---|---|
| Lộ đáp án qua `start` | Thấp/Cao | `assertNoSecretsInPayload` + e2e đối chứng âm/dương |
| Đua 2 tab start cùng parts | TB/Thấp | partial unique + `on conflict` |
| Snapshot phiên lệch | TB/Thấp | đếm lại mọi phiên mở mỗi check; reset đóng phiên |
| Function mới trước migration → 500 | TB/Cao | runbook 10: `db push` trước |
| Xoá đề 500 vì FK restrict | TB/TB | `delete-exam` đếm `study_sessions` + e2e |

## Security Considerations
- Bảng deny-all, RPC chỉ `service_role`; client không đọc `questions` (NEVER #2). Rate/size: answers ≤ 10, parts ≤ 7,
  seconds kẹp. Log lỗi chỉ mã, không tên học viên.

## Rollback
- Deploy lại 4 function bản trước; `supabase functions delete practice-study`; bảng/RPC để lại vô hại (drop = migration riêng).

## Kết quả
- Migration `20261224120000_study_mode.sql` áp local sạch (`migration up --include-all`). Thêm 1 helper nội bộ `study_recount_sessions`
  (revoke cả service_role) dùng chung cho start/check — ngoài 6 RPC của spec.
- `practice-study` (start/check/progress/reset) gate `is_disabled` ở dispatch cho MỌI action; `[functions.practice-study] verify_jwt=false`.
- Hợp đồng: `start` → `{session:{id,parts,totalCount,doneCount}|null, allDone, exam:{id,title}, groups[image_path,audio_path], questions}`;
  `check` → `{questions:[{id,selected,is_correct,correct_answer,explanation}], transcript, session:{done,total,correct}}`;
  `progress` → `{parts:[{part,done,total}]}`; `reset` → `{deleted, parts}`. `practice-exam wrong` → `{groups, questions[+selected,isCorrect:false]}`.
  `practice-history list` thêm `studySessions[]` (snake_case đúng `StudySessionRow` của phase 06). `vocab exam-counts` → `{counts:[{examId,count}]}`;
  `vocab list` nhận `examId?`. `delete-exam` → 409 `has_study_sessions`.
- Từ review đợt 1: `practice-exam detail` lỗi RPC neighbors → log + `{prev:null,next:null}`; `practice-hub` lỗi RPC tags → log + tags thường không `examCount`.
- Test: `study-mode.sql` 51/51, `schema-invariants` 35/35 (13 bảng deny-all), 3 SQL test đợt 1 vẫn xanh; e2e `verify-practice-study-fn` 57,
  `verify-wrong-questions-fn` 18, `verify-practice-history-fn` 68, `verify-vocab-fn` 74, `verify-delete-exam` 34, `verify-rls` 29; deno check/lint sạch.
- Chưa làm (ngoài quyền sở hữu): `scripts/delete-exam.ts` (CLI) chưa đếm `study_sessions` → xoá đề chỉ có phiên Luyện tập sẽ xoá media rồi lỗi FK ở bước DB.
  Cần sửa ở phase 10 (hoặc giao phase 07 thêm file này).
