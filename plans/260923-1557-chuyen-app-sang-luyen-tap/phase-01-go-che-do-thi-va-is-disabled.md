# Phase 01 — Gỡ chế độ thi + `is_disabled` + viết lại CLAUDE.md

## Context Links

- [plan.md](plan.md) · [brainstorm A1–A4 + "Cần để ý"](../reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md)
- Schema gốc: `supabase/migrations/20260728120000_initial_schema.sql` (exam_attempts/attempt_answers),
  `20260805170000_exam_links_and_join.sql`, `20260731120000_protect_submitted_attempt.sql`,
  `20260731100100_cron_auto_grade.sql`, `20260805090000_edit_exam_group_function.sql` (EDIT_PUBLISHED + regrade),
  `20260805180000_practice_mode.sql` + `20260806200000_practice_multi_part.sql` (`practice_start_attempt`),
  `20260820230000_practice_dashboard_stats.sql` (`practice_dashboard_overview` trả `practice_enabled`)
- `docs/deployment.md` · `supabase/config.toml` (khối `[functions.*]`)

## Overview

- **Priority:** P1 · **Status:** ✓ DONE local (commit 440abbe, verified offline/all) · **Effort:** 9h
- ✓ Xoá hẳn đường thi (route, 8 Edge Function, bảng + dữ liệu, SQL, cron, trang GV, script verify).
- ✓ Một cờ `exams.is_disabled boolean not null default false` thay `is_published` + `practice_enabled`.
- ✓ Bỏ khoá sửa đề đang mở. Nút ẩn/hiện đề trên danh sách đề + trang sửa đề. Sửa `delete-exam`.
- ✓ Viết lại CLAUDE.md cho thế giới chỉ-luyện-tập. Cập nhật `docs/deployment.md`.
- **Remote deployment:** hoãn, chờ user confirm (xóa dữ liệu thi prod).

## Key Insights

1. **Thứ tự drop là tính đúng.** `protect_submitted_attempt` chặn xoá hàng `submitted` ở MỌI role
   — `drop table exam_attempts` KHÔNG kích trigger row-level, nhưng drop trigger + function trước là
   cách không phụ thuộc chi tiết đó (brainstorm yêu cầu). Cron phải unschedule TRƯỚC khi drop
   `grade_expired_attempts` (không thì job chạy 5'/lần và lỗi mãi trong `cron.job_run_details`).
   `attempt_answers` → `exam_attempts` (có `link_id` FK sang `exam_links`) → `exam_links`.
2. **plpgsql không theo dõi phụ thuộc.** Drop bảng/cột KHÔNG báo lỗi dù hàm còn tham chiếu — lỗi nổ
   lúc chạy. Hàm còn sống mà tham chiếu thứ bị xoá phải `create or replace` trong CÙNG migration:
   - `edit_exam_group(jsonb)` — cổng `EDIT_PUBLISHED` (đọc `is_published`) + đếm `exam_attempts`
     cho `submitted_count`. Chép thân từ `20260805090000` (bản duy nhất), bỏ cổng 2 + khối đếm; trả
     `{ok, orphaned_media}` (bỏ `answers_changed`, `submitted_count` — chỉ phục vụ RegradePrompt).
   - `practice_start_attempt(uuid,uuid,text,integer[],integer)` — gate `practice_enabled` → `is_disabled`.
     GIỮ mã lỗi `PRACTICE_CLOSED` (khỏi sửa `_shared/practice-errors.ts`). KHÔNG đụng `started_at` (phase 03).
   - `practice_dashboard_overview()` trả cột `practice_enabled` → đổi kiểu trả về ⇒ `drop` + `create` trả `is_disabled`.
   - `regrade_exam_answers` + `remap_scaled_scores` chỉ đụng `exam_attempts` → drop. `score-conversion`
     function gọi `remap_scaled_scores` sau khi lưu → bỏ lời gọi, trả `{ok, saved}`.
3. **Dữ liệu cờ cũ:** `is_disabled = not practice_enabled` — đề đang ẩn khỏi luyện tập vẫn ẩn; đề đang
   mở vẫn mở. A2: đề MỚI tạo mặc định hiện (`default false`) — `import_exam` không set cờ nào nên tự đúng.
4. **Những thứ "exam" mà luyện tập đang dùng — GIỮ, cắt gọn tại chỗ, KHÔNG dời thư mục** (§11 sửa đúng chỗ):
   - `features/exam/exam-api.ts` → chỉ còn `mediaUrl` (dùng bởi `use-sequential-audio`, `use-audio-preload`,
     `passage-panel`, `review-group-card`, `dictation-player`, `group-media-panel`).
   - `features/exam/exam-errors.ts` → chỉ `MalformedPayloadError` (practice-api, practice-history-api, dictation-api).
   - `features/exam/exam-types.ts` → `ClientQuestion`, `ClientGroup`, `AudioSegment` (answer-options, question-group).
   - `features/exam/answer-storage.ts` → chỉ type `AnswerOption`, `AnswerMap` (practice session state thuần React).
   - `features/exam/use-answer-store.ts` → chỉ `safeLocalStorage` (practice-identity-store).
   - `features/exam/timer-math.ts` → `formatCountdown`, `COUNTDOWN_WARNING_SECONDS` (practice sessions).
   - `features/exam/audio/{listening-timeline,use-sequential-audio,use-audio-preload}.ts`,
     `components/{answer-options,passage-panel,question-group}.tsx` — nguyên vẹn.
   - Edge `_shared/exam-sections.ts` → bỏ `partsForPhase` + import `AttemptPhase` (giữ `filterToParts`,
     `LISTENING_PARTS`, `READING_PARTS` cho practice). `_shared/signed-urls.ts` → bỏ `INTRO_*` (intro chỉ đường thi).
   - `features/result/components/*` GIỮ (A1). `result-view.tsx`/`result-api.ts` (trang kết quả `/t/`) → xoá;
     `result-types.ts` bỏ `LockedResult/UnlockedResult/ExamResult/isUnlocked`, giữ type review.
5. **Cô lập theme `/t/` hết nghĩa → XOÁ, không retarget.** Không còn màn nào cần token xám/"luôn sáng".
   Xoá khối `.theme-exam-neutral` + `:not(.theme-exam-neutral *)` trong `@custom-variant dark` (`src/index.css`),
   luật route `/t/` `/j/` trong `public/theme-init.js` + `src/lib/theme/theme-preference-store.ts`,
   script `verify-exam-theme-isolation.ts`. `verify-dark-mode-isolation.ts` giữ phép (b) (tập token
   `.dark` ⊇ `:root`) + phần khớp key của (c); bỏ (a) và phần luật route. Đổi tên thành
   `verify-dark-mode-tokens.ts` KHÔNG làm (churn) — giữ tên script.
6. **Guard còn nghĩa:** `verify:client-key`, `verify:row-cap` (bỏ `attempt_answers` khỏi `PER_QUESTION_TABLES`),
   `verify:student-bundle` (điểm neo `routes/take-exam.tsx` → `routes/practice-shell.tsx`),
   `verify:breadcrumbs`, `verify:listening-timeline`, `verify:dictation-blanks`, `verify:pdf-cutter`,
   `verify:score-conversion`, `verify:edit-dirty-state`, validator/import/audio-cut. `verify:client-guards`
   chỉ kiểm `take-exam.tsx` → XOÁ. `verify:student-parse` bỏ phần `displayStatus` (file đích bị xoá).
7. **`delete-exam`** (`supabase/functions/delete-exam/index.ts`): bỏ đếm `exam_attempts` + `exam_links` và bước
   xoá link. GIỮ chặn khi có `practice_attempts` (FK `restrict`, lịch sử HS đi theo đề) — thông điệp mới:
   "…Muốn ẩn đề: bật Ẩn đề (is_disabled)". Phase 04 thêm `dictation_attempts` vào cùng chỗ.
   Script CLI `scripts/delete-exam.ts` sửa y hệt.
8. **Xoá HS** giờ cascade lịch sử luyện tập (FK `practice_attempts.student_id … cascade`), không còn FK
   `restrict` từ `exam_attempts` chặn. Sửa comment + câu xác nhận trong `use-students.ts`/`student-row.tsx`:
   "Xoá học sinh sẽ xoá toàn bộ lịch sử luyện tập của em này."
9. `exams.duration_listening/duration_reading` GIỮ ở phase này (phase 03 thôi đọc; không drop vì
   `import_exam` + fixture còn ghi — ngoài phạm vi).
10. Remote: sau `db push`, function thi cũ VẪN SỐNG trên prod tới khi `supabase functions delete` — phải xoá tường minh.

## Requirements

- Functional: không route `/t/:token`, `/j/:slug`; không trang GV Lượt thi/Kết quả thi/link lớp;
  danh sách đề có cột trạng thái + nút "Ẩn đề/Hiện đề"; trang sửa đề có cùng nút, không banner khoá,
  sửa được mọi lúc; xoá đề không lượt luyện tập → xoá được.
- `practice-hub`, `dictation-payload`, `practice_start_attempt` lọc `is_disabled = false`.
  `practice-history?action=detail` KHÔNG kiểm cờ (quyết định §9 cũ giữ nguyên: lượt đã nộp xem lại vĩnh viễn).
- Non-functional: `db reset` sạch; build/lint/verify xanh; file < 200 dòng.

## Architecture

### Migration `supabase/migrations/20260924090000_remove_exam_mode.sql` (một file, thứ tự cố định)

```sql
-- 1. cron (idempotent: chỉ unschedule nếu job tồn tại)
select cron.unschedule(jobid) from cron.job where jobname = 'auto-grade-expired-attempts';
-- 2. trigger + function bảo vệ
drop trigger if exists protect_submitted_attempt on public.exam_attempts;
drop function if exists public.protect_submitted_attempt();
-- 3. hàm SQL thi
drop function if exists public.grade_expired_attempts();
drop function if exists public.grade_attempt(uuid);
drop function if exists public.attempt_deadlines(uuid);
drop function if exists public.add_stall_credit(uuid, integer);
drop function if exists public.exam_question_stats(uuid);
drop function if exists public.remap_scaled_scores();
drop function if exists public.regrade_exam_answers(uuid, uuid);
drop function if exists public.join_exam_link(uuid, text);
-- 4. bảng (con trước cha)
drop table public.attempt_answers;
drop table public.exam_attempts;
drop table public.exam_links;
-- 5. cờ mới
alter table public.exams add column is_disabled boolean not null default false;
update public.exams set is_disabled = not practice_enabled;
comment on column public.exams.is_disabled is 'GV an de khoi hoc vien. Mac dinh hien ngay khi tao.';
-- 6. hàm còn sống tham chiếu cờ/bảng cũ
create or replace function public.edit_exam_group(payload jsonb) ...      -- bỏ cổng 2 + đếm attempt
create or replace function public.practice_start_attempt(... integer[] ...) -- not found or is_disabled
drop function public.practice_dashboard_overview();
create function public.practice_dashboard_overview() returns table (..., is_disabled boolean, ...)
  -- giữ nguyên revoke/grant: revoke public, anon; grant authenticated
-- 7. cột cũ
alter table public.exams drop column is_published, drop column practice_enabled;
```

pg_cron extension GIỮ (vô hại, đảo được). Revoke/grant của mọi hàm tạo lại chép y bản cũ.

### Edge Function sau phase

| Giữ (sửa) | Xoá |
|---|---|
| `practice-hub` (`.eq('is_disabled', false)`), `practice-start`, `practice-submit`, `practice-join`, `practice-history` (chỉ sửa comment), `dictation-start` (`_shared/dictation-payload.ts` lọc `is_disabled`), `edit-exam` (bỏ `action=regrade`; `read` select `is_disabled`, bỏ `attempts`), `delete-exam`, `import-exam`, `score-conversion` (bỏ remap) | `join-exam`, `start-attempt`, `start-listening`, `sync-answers`, `submit-attempt`, `report-stall`, `get-result`, `dev-skip-listening` |

`_shared` xoá: `attempt-answers.ts`, `attempt-lookup.ts`, `attempt-state.ts`, `result-payload.ts`, `session-payload.ts`.
`config.toml`: xoá 8 khối `[functions.<thi>]` + comment kèm; comment `dictation-start`/`practice-*` bỏ nhắc `practice_enabled`.

### Teacher UI sau phase

```
/teacher/exams            TeacherExams → ExamRow: tiêu đề · badge "Đang hiện"/"Đã ẩn" · [Sửa] · menu(Ẩn/Hiện, Xoá)
/teacher/exams/:id/edit   PageHeader + ExamVisibilityToggle + EditNavigator/GroupEditCard (không banner, không regrade)
```
- `src/features/teacher/use-exams.ts` (MỚI): `useExams()` select `id, title, is_disabled, created_at`;
  `useSetExamDisabled()` update `is_disabled` qua PostgREST (RLS `created_by = auth.uid()` có sẵn).
- `src/features/teacher/components/exam-visibility-toggle.tsx` (MỚI, thay `practice-toggle.tsx` + `publish-toggle.tsx`):
  nút + xác nhận; câu cảnh báo khi HIỆN: "Học viên đã định danh sẽ thấy đề, đáp án, giải thích và transcript."

## Related Code Files

### Tạo
- `supabase/migrations/20260924090000_remove_exam_mode.sql`
- `src/features/teacher/use-exams.ts`, `src/features/teacher/components/exam-visibility-toggle.tsx`

### Xoá — frontend
- Routes: `src/routes/take-exam.tsx`, `src/routes/join-exam.tsx`, `src/routes/teacher/exam-attempts.tsx`, `src/routes/teacher/results.tsx`
- `src/features/exam/`: `join-api.ts`, `join-token-store.ts`, `listening-exam.tsx`, `reading-exam.tsx`,
  `use-answer-sync.ts`, `use-exam-timer.ts`, `validate-payload.ts`, `dev-skip-listening-button.tsx`,
  `audio/listening-api.ts`, `audio/use-stall-detector.ts`, `components/exam-header.tsx`, `components/listening-gate.tsx`,
  `components/listening-header.tsx`, `components/listening-intro.tsx`, `components/listening-start-screen.tsx`, `components/submit-confirm.tsx`
- `src/features/result/result-view.tsx`, `src/features/result/result-api.ts`
- `src/features/teacher/`: `attempt-row.ts`, `attempt-display-status.ts`, `exam-link-status.ts`, `export-results-csv.ts`,
  `publish-toggle.tsx`, `use-attempts.ts`, `use-exam-links.ts`, `use-results.ts`, `use-practice-toggle.ts`,
  `components/attempt-status-table.tsx`, `components/create-link-form.tsx`, `components/exam-link-list.tsx`,
  `components/exam-link-row.tsx`, `components/practice-toggle.tsx`, `components/question-stats-table.tsx`,
  `components/score-table.tsx`, `components/unlock-review-dialog.tsx`,
  `edit/components/published-lock-banner.tsx`, `edit/components/regrade-prompt.tsx`

### Xoá — backend
- `supabase/functions/{join-exam,start-attempt,start-listening,sync-answers,submit-attempt,report-stall,get-result,dev-skip-listening}/` (cả thư mục)
- `supabase/functions/_shared/{attempt-answers,attempt-lookup,attempt-state,result-payload,session-payload}.ts`
- `supabase/tests/{attempt-token-generation,exam-question-stats,join-exam-link}.sql`

### Xoá — scripts (+ entry `package.json`)
`verify-attempt-state`, `verify-answer-storage`, `verify-deadline-parity`, `verify-dev-skip-listening`,
`verify-get-result`, `verify-grade-attempt`, `verify-grade-cron`, `verify-join-exam`, `verify-join-flow`,
`verify-link-status`, `verify-listening-payload`, `verify-no-answer-leak`, `verify-publish-toggle`,
`verify-report-stall`, `verify-results-csv`, `verify-submit-attempt`, `verify-sync-answers`,
`verify-sync-answers-guards`, `verify-exam-theme-isolation`, `verify-client-regression-guards`,
`upload-intro-audio.ts` (+ `upload:intro`). npm: `test:token-generation[:remote]`, `test:question-stats[:remote]`, `test:join-link[:remote]`.

### Sửa
- `src/app.tsx` (bỏ 2 route + import + viết lại comment đầu: 4 route gate-roster + `/teacher/*`)
- `src/routes/teacher/teacher-app.tsx` (bỏ 2 route), `teacher-breadcrumbs.ts` (bỏ `/attempts`, `/results`),
  `exams.tsx`, `edit-exam.tsx` (bỏ lock/regrade, thêm toggle), `scores.tsx` (bỏ "chấm lại N bài"),
  `students.tsx`/`student-practice.tsx` (câu "mở luyện tập" → "hiện đề")
- `src/features/teacher/components/exam-row.tsx`, `practice-overview-table.tsx`, `student-row.tsx`;
  `use-practice-dashboard.ts`, `use-students.ts`; `edit/{edit-types,edit-api,use-exam-editor}.ts`;
  `scores/use-score-conversion.ts` (`ScoreSaveResult` bỏ `regraded`); `delete/*` (thông điệp)
- Cắt gọn (Key Insight 4): `features/exam/{exam-api,exam-errors,exam-types,answer-storage,use-answer-store,timer-math}.ts`,
  `features/result/result-types.ts`, `src/lib/supabase-client.ts` (comment)
- Theme: `src/index.css`, `public/theme-init.js`, `src/lib/theme/theme-preference-store.ts`, `src/components/theme-toggle.tsx` (comment)
- Edge: `practice-hub/index.ts`, `_shared/dictation-payload.ts`, `_shared/exam-payload.ts` (comment), `_shared/exam-sections.ts`,
  `_shared/signed-urls.ts`, `edit-exam/{index,read-exam-action,save-group-action}.ts`, `delete-exam/index.ts`, `score-conversion/index.ts`, `practice-history/detail-action.ts` (comment)
- `supabase/config.toml`
- SQL tests: `schema-invariants.sql` (bỏ khối exam_attempts; allow-list bảng grant authenticated = `exams, students`),
  `rls-teacher-policies.sql` (bỏ exam_attempts), `edit-exam-group.sql` (bỏ case EDIT_PUBLISHED, thêm case "sửa đề đang hiện OK"),
  `practice-mode.sql` + `practice-dashboard-stats.sql` (`practice_enabled` → `is_disabled`)
- Scripts: `lib/exam-fixtures.ts` (bỏ `buildAttempt/readAnswerRows/cleanupAttempt`, fixture không set cờ), `lib/grading-fixtures.ts`
  (bỏ helper attempt: `putAnswerAt/readAttemptScore/callGradeAttempt/setAttemptTiming/sqlDeadlines`; giữ score-conversion seed),
  `delete-exam.ts`, `verify-rls.ts`, `verify-client-key-lockdown.ts` (`TEACHER_ONLY = ['exams','students']`),
  `verify-score-conversion-page.ts` (bỏ phần remap/attempt), `verify-delete-exam.ts`, `verify-edit-exam.ts`,
  `verify-dictation-fn.ts`, `verify-import-exam-web.ts`, `verify-practice-{functions,flow,history-fn,scope}.ts`,
  `verify-postgrest-row-cap.ts`, `verify-student-bundle.ts`, `verify-dark-mode-isolation.ts`, `verify-student-parse.ts`, `verify-timer-math.ts` (chỉ giữ case `formatCountdown`)
- `package.json`: `verify:offline`, `verify:all`, `verify:all:remote` bỏ entry đã xoá
- `CLAUDE.md` (viết lại), `docs/deployment.md`

## Implementation Steps

1. **Migration** theo Architecture. `npm run db:reset` → phải sạch. `psql` kiểm: `\dt public.*` không còn 3 bảng;
   `select * from cron.job` rỗng; `\df public.*` không còn 9 hàm.
2. **Edge**: xoá 8 thư mục + 5 file `_shared`; sửa các function giữ lại; `config.toml`. `deno check` từng function còn lại.
3. **Frontend**: xoá route/feature theo danh sách; cắt gọn module giữ lại; `use-exams.ts` + `exam-visibility-toggle.tsx`;
   sửa `exam-row.tsx`, `edit-exam.tsx` (xoá `readOnly`, `PublishedLockBanner`, `RegradePrompt`, khối kết quả regrade → file ngắn lại).
   `npm run build` sau mỗi cụm xoá — `tsc` là máy dò import mồ côi.
4. **Theme**: gỡ cô lập (Key Insight 5).
5. **Scripts/tests**: xoá + sửa theo danh sách; cập nhật `package.json`. Chạy từng nhóm.
6. **CLAUDE.md** viết lại (khung dưới). **`docs/deployment.md`**: "18 functions" → 10 (practice-join/hub/start/submit/history,
   dictation-start, edit-exam, import-exam, delete-exam, score-conversion), xoá dòng "Sau kỳ thi thật…", thêm mục
   "Gỡ function cũ trên remote" (lệnh dưới).
7. Grep sạch: `grep -rn "is_published\|practice_enabled\|exam_attempts\|exam_links\|attempt_answers\|/t/:token\|/j/:slug\|theme-exam-neutral" src supabase/functions scripts supabase/tests public` = 0
   (ngoại lệ: `supabase/migrations/2026072…–20260923…` cũ — không sửa).

### Khung CLAUDE.md mới (giữ số mục để các tham chiếu `§N` còn đúng)

| § | Nội dung |
|---|---|
| 1 | Bối cảnh: HS (roster, không tài khoản) tự luyện tập + dictation trên kho đề; GV quản lý đề bằng tag, theo dõi từng HS. Không thương mại, không public. Tech stack giữ. |
| 2 | **NEVER (bản mới):** (1) `service_role` rời Edge secrets; (2) client (`anon`/`authenticated`) query thẳng `questions`/`question_groups` — mọi đọc đề qua Edge Function có gate; (3) bucket public; (4) commit nội dung đề; (5) route public — chỉ `/`, `/practice*`, `/dictation*`, `/history*` gác bằng tên roster + `/teacher/*` auth; (6) liệt kê/gợi ý/autocomplete tên roster, khớp tên có `unaccent`; (7) lấy `studentId` từ body thay vì `identityToken`; (8) phục vụ đề `is_disabled = true` cho luyện MỚI/tab đáp án (lượt đã nộp vẫn xem lại); (9) điểm = đúng × 5; (10) anti-DevTools. **Ghi rõ đã bỏ:** NEVER #1/#3/#4 cũ + gate §8 — đáp án/transcript lộ cho HS đã định danh là CHỦ ĐÍCH (A3). |
| 3 | Hằng số TOEIC (giữ) + full test 120' cố định (phase 03). |
| 4 | Schema còn lại (`exams.is_disabled`, practice_*, dictation_* phase 04, tags phase 02). Bỏ mọi đoạn về link/attempt/clamp. Giữ lý do "bảng riêng", "is_correct NOT NULL", định danh roster. |
| 5 | Pipeline nhập đề (giữ). |
| 6 | Audio: một file mỗi group; luyện tập phát bằng `useSequentialAudio` offset client; bỏ stall credit/resume-by-offset server. |
| 7 | State client: đáp án luyện tập trong React state (F5 = mất lượt dở, chấp nhận); TanStack CHỈ `/teacher` (giữ nguyên lý do + `verify:student-bundle`). |
| 8 | Xem đáp án: tự do cho HS đã định danh khi đề không `is_disabled`; lịch sử đã nộp xem lại vĩnh viễn bất kể cờ. `assertNoSecretsInPayload` chỉ còn ở `practice-start` (payload làm bài gọn), không phải hàng rào bảo mật. |
| 9 | Cấu hình bắt buộc: private repo, gitignore, gitleaks, tắt signup, bucket private, noindex, tắt preview Vercel, service_role; `is_disabled` = cách ẩn đề (hiện đề = lộ đáp án + transcript cho mọi token định danh). |
| 10 | Lộ trình: bảng các phase của plan này (thay bảng 13 bước cũ); bỏ mục link lớp/sửa đề-khoá/regrade. |
| 11 | Nguyên tắc code + commit (giữ nguyên, kể cả cấm `Co-Authored-By`). |
| 12 | Bản quyền (giữ; nhấn mạnh hệ thống đóng = roster + noindex là lý do duy nhất chấp nhận A3). |

## Todo List

- [x] Migration `20260924090000_remove_exam_mode.sql` + `db:reset` sạch
- [x] Xoá 8 Edge Function + 5 `_shared` + khối `config.toml`
- [x] Sửa practice-hub / dictation-payload / edit-exam / delete-exam / score-conversion
- [x] Xoá route + feature frontend thi; cắt gọn module giữ lại
- [x] `use-exams.ts` + `exam-visibility-toggle.tsx` trên danh sách đề + trang sửa đề
- [x] Gỡ khoá sửa đề (banner, readOnly, regrade)
- [x] Gỡ cô lập theme `/t/`
- [x] Xoá/sửa scripts + SQL tests + `package.json`
- [x] Viết lại CLAUDE.md; sửa `docs/deployment.md`
- [x] Grep sạch (step 7)
- [ ] **Remote:** `supabase db push` + functions deploy/delete + Vercel (hoãn)

## Success Criteria

```bash
npm run db:reset
npm run build && npm run lint
npm run verify:offline           # client-key, row-cap, listening-timeline, validator, audio-cut, pdf-cutter,
                                 # dictation-blanks, score-conversion, edit-dirty-state, student-parse,
                                 # student-bundle, dark-mode-isolation, breadcrumbs
npm run test:schema && npm run test:rls-teacher && npm run test:edit-exam-group \
  && npm run test:practice && npm run test:practice-dashboard && npm run test:import-atomicity
npm run verify:all               # + practice-fn/history/flow/scope, dictation-fn, rls, lockdown, import, edit-exam, delete-exam, score-conversion-page
```
- SQL tests mới/sửa (trong file hiện có): `practice-mode.sql` — `is_disabled = true` → `practice_start_attempt` ném `PRACTICE_CLOSED`;
  `edit-exam-group.sql` — sửa group của đề đang hiện thành công; `schema-invariants.sql` — `to_regclass('public.exam_attempts') is null`,
  không job cron `auto-grade-expired-attempts`, `exams.is_disabled` default false.
- `verify:delete-exam`: đề không lượt → 200 xoá; đề có `practice_attempts` → 409 `has_practice_attempts`.
- Tay (local): import đề mới → `/practice` thấy ngay; bấm "Ẩn đề" → biến khỏi hub + `/dictation`; lượt đã nộp của đề đó vẫn mở ở `/history/:id`;
  `/t/abc` và `/j/abc` → "Không tìm thấy trang".

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Hàm plpgsql còn tham chiếu bảng/cột đã drop, nổ lúc chạy | Trung bình | Cao | Key Insight 2; grep `supabase/migrations` lấy mọi hàm có `is_published\|practice_enabled\|exam_attempts` rồi đối chiếu danh sách drop/replace; SQL tests gọi thật từng hàm còn sống |
| Xoá nhầm module luyện tập đang import | Trung bình | Trung bình | Dùng bảng Key Insight 4; `npm run build` sau mỗi cụm xoá |
| Remote: cửa sổ giữa `db push` và deploy function mới → practice-* đọc cột đã drop (500) | Cao | Trung bình (lớp đóng, vài phút) | Làm ngoài giờ học; chạy liền: push → deploy → delete → vercel |
| Function thi cũ sống sót trên prod (gọi được, lỗi 500) | Cao nếu quên | Thấp | Bước `functions delete` trong runbook + kiểm `supabase functions list` |
| CLAUDE.md mới bỏ sót quy tắc bảo mật còn nghĩa | Thấp | Cao | Đối chiếu từng NEVER cũ: giữ / bỏ (lý do A3) / gộp — bảng trong PR description |

## Security Considerations

- A3 nới đáp án cho HS đã định danh; KHÔNG nới cho `anon` internet: RLS `questions`/`question_groups` vẫn deny `anon`/`authenticated`,
  đọc qua Edge Function gate `identityToken` + `is_disabled`.
- `service_role`, bucket private, noindex, không route public — không đổi.
- Xoá HS cascade lịch sử luyện tập — hành vi đã có, giờ nói rõ trong câu xác nhận.

## Triển khai remote (hoãn)

```bash
supabase db push                                   # migration 20260924090000
supabase functions deploy practice-hub practice-start dictation-start edit-exam delete-exam score-conversion
for f in join-exam start-attempt start-listening sync-answers submit-attempt report-stall get-result dev-skip-listening; do
  supabase functions delete "$f" --project-ref qufximgmstophbdysilg; done
supabase functions list --project-ref qufximgmstophbdysilg   # còn đúng 10 function
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run verify:all:remote
```
Gộp phase 00 vào đây nếu chưa làm (deploy `practice-hub` bản mới là đủ).

## Next Steps

- Mở khoá phase 02 (tag + hub) và phase 04 (dictation, bắt đầu sau khi 02 merge).
