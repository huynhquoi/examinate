# Phase 04 — Dictation: đục cố định, GV `[từ]`, nộp bài + lưu + lịch sử riêng

## Context Links

- [plan.md](plan.md) · [brainstorm C1–C5 + "Cần để ý" (2 bug client)](../reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md)
- Lib đục lỗ: `src/lib/dictation/blank-transcript.ts` (211 dòng; `buildCloze(text, {rate, rng})` — `rng` mặc định `Math.random`,
  tiêm được; `normalizeAnswer` chỉ hạ hoa + gộp space, GIỮ dấu câu) · test `scripts/verify-dictation-blanks.ts`
- Edge: `supabase/functions/dictation-start/index.ts`, `_shared/dictation-payload.ts` (đọc `question_groups.transcript`, Part 1–4;
  KHÔNG gọi `assertNoSecretsInPayload` — chủ đích), precedent import `../../../src/lib/*.ts` từ Edge
  (`edit-exam/validate-group-edit.ts`, `score-conversion/index.ts`)
- Client: `src/routes/dictation.tsx`, `src/features/dictation/{use-dictation-flow,dictation-api,dictation-types}.ts`,
  `components/{cloze-transcript,dictation-player,dictation-group-picker,dictation-exam-picker}.tsx` (có nút kiểm tra `checked`)
- Bug 1: `src/features/exam/audio/use-audio-preload.ts` — không timeout; không `canplaythrough` lẫn `error` → `ready` kẹt `false`
  (dùng bởi `src/features/practice/use-listening-playback.ts`).
- Bug 2: `use-dictation-flow.ts` `refreshAudioUrls` ← `dictation.tsx:118` `onAudioError` — file audio hỏng/thiếu → lỗi → làm mới → lỗi… vô hạn.
- Sửa đề: `edit_exam_group` (bản phase 01), `supabase/functions/edit-exam/{read-exam-action,save-group-action,validate-group-edit}.ts`,
  `src/features/teacher/edit/{edit-types,edit-api,group-dirty-state}.ts`, `components/group-passages-panel.tsx` (textarea transcript)
- Breadcrumb: `src/routes/student-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`

## Overview

- **Priority:** P2 · **Status:** ✓ DONE local (commit 98f5171, verified offline/all) · **Effort:** 6h · **Phụ thuộc cứng:** 01 · **Bắt đầu sau:** 02 merge · **Song song được với:** 03
- ✓ Đơn vị = MỘT group Listening (C1). GV đánh dấu `[từ]` trong trường riêng ở trang sửa đề; group chưa đánh dấu → tự đục CỐ ĐỊNH theo group id (C2).
- ✓ Chấm không phân biệt hoa/thường, bỏ dấu câu. Nghe lại tuỳ ý, KHÔNG nút kiểm tra; Nộp bài → hiện đáp án + đúng/sai + lưu lượt (C3/C4). Làm lại = lượt mới.
- ✓ Lịch sử dictation riêng trong khu dictation (C5). Sửa 2 bug client.
- **Remote deployment:** hoãn.

## Key Insights

1. **`dictation_template` là cột RIÊNG (planner chốt), không nhét `[ ]` vào `transcript`.** `transcript` hiện ở 3 nơi
   (tab đáp án phase 02, review card, sửa đề) — nhét dấu vào đó buộc strip ở mọi nơi hiển thị, và transcript import từ Excel có sẵn `[`
   sẽ đột nhiên thành ô trống. Cái giá của cột riêng = lệch khi GV sửa transcript mà quên template → trang sửa đề cảnh báo
   khi `stripMarks(template)` ≠ `transcript` (so sau chuẩn hoá khoảng trắng). CHECK `dictation_template is null or part between 1 and 4`.
2. **Server là nguồn duy nhất của bộ ô.** `dictation-start` trả `markedText` (văn bản đã đánh dấu `[từ]` — template của GV nếu có
   ≥1 cặp `[ ]`, ngược lại `buildCloze(transcript, {rng: seededRng(group.id)})` chuyển về dạng đánh dấu). Client chỉ PARSE `markedText`.
   `dictation-submit` tính lại `markedText` từ DB → chấm server-side. Lib đặt ở `src/lib/dictation/*` và Edge import bằng
   `../../../src/lib/...` (tiền lệ có sẵn) — một bản code cho cả hai phía (DRY).
3. **Cố định = seed từ group id**: FNV-1a 32-bit của chuỗi uuid → mulberry32. Không phụ thuộc thứ tự gọi, không phụ thuộc máy.
   Đổi `DEFAULT_BLANK_RATE` hay thuật toán tách từ sẽ ĐỔI bộ ô tự đục của mọi group — ghi trong comment + CLAUDE.md;
   lượt cũ không bị ảnh hưởng vì lưu snapshot (KI 4).
4. **Lượt lưu SNAPSHOT `marked_text`** + `answers` (mảng chuỗi theo thứ tự ô). Xem lại lượt cũ dựng từ snapshot, KHÔNG từ DB hiện tại
   → GV sửa template sau đó không làm sai lịch sử. Không có hàng "đang làm": chỉ INSERT lúc nộp (khác practice, không cần resume).
5. **Chống lệch lúc nộp:** client gửi `blankCount` nhìn thấy; server tính lại khác → 409 `dictation_changed` ("Đoạn này vừa được GV sửa — mở lại").
6. **`normalizeAnswer` mới**: NFC → hạ chữ thường → bỏ mọi ký tự không phải chữ/số/khoảng trắng (`/[^\p{L}\p{N}\s]/gu`) → gộp khoảng trắng → trim.
   "don't" ≡ "dont", "U.S." ≡ "us". Cập nhật test hiện có trong `verify-dictation-blanks.ts` (hành vi cũ giữ dấu nháy là CHỦ ĐÍCH cũ — đổi theo C2).
7. **Kích thước lib:** `blank-transcript.ts` đã 211 dòng → tách: `seeded-rng.ts`, `marked-text.ts` (`parseMarkedText`, `clozeToMarkedText`,
   `stripMarks`, `countMarks`, `validateTemplate`), `resolve-dictation-cloze.ts` (`resolveMarkedText({transcript, template, groupId})`).
8. **Bug 1 fix:** `useAudioPreload` thêm timeout 15s → `{ready: true, failed: true}` (nút Bắt đầu mở, UI hiện cảnh báo sẵn có cho `failed`).
   Dọn timer trong cleanup. Không đổi API. **Bug 2 fix:** `refreshAudioUrls` giữ `useRef<Set<string>>` các `examId` đã làm mới trong phiên
   → mỗi đề làm mới TỐI ĐA một lần; lần lỗi sau hiện "Không phát được audio" tại chỗ, transcript vẫn điền được.
9. Thời lượng dictation: client đo mount → nộp, server kẹp `[0, 10800]` (cùng lý do phase 03 KI 1). Hiển thị bằng `formatCountdown` có sẵn.

## Requirements

- HS `/dictation`: chọn đề (hub phase 02, `listeningOnly`) → chọn group → nghe + điền → **Nộp bài** → mỗi ô tô xanh/đỏ kèm đáp án,
  "Đúng x/y ô", thời gian; lưu. Nút "Làm lại" = lượt mới (ô trống, cùng bộ ô).
- Tab/route "Lịch sử" trong khu dictation: danh sách lượt (ngày, đề, Part + thứ tự group, x/y, thời gian) mới nhất trên đầu,
  phân trang 20; bấm → chi tiết (snapshot).
- GV: trong group Part 1–4, ô "Mẫu đục lỗ" + nút "Chép từ transcript" + đếm số ô `[ ]` + cảnh báo lệch transcript; lưu cùng group.
- Gate: identity token + đề `is_disabled = false` cho `start`/`submit`; `history` không kiểm cờ (cùng quyết định lịch sử luyện tập).

## Architecture

### Migration `20260927090000_dictation_attempts.sql`

```sql
alter table public.question_groups add column dictation_template text,
  add constraint question_groups_dictation_listening_only
    check (dictation_template is null or part between 1 and 4);

create table public.dictation_attempts (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.students (id) on delete cascade,
  exam_id          uuid not null references public.exams (id) on delete restrict,   -- cùng lý do practice_attempts
  group_id         uuid not null references public.question_groups (id) on delete cascade,
  blank_source     text not null check (blank_source in ('teacher', 'auto')),
  marked_text      text not null,                                   -- snapshot
  answers          jsonb not null check (jsonb_typeof(answers) = 'array'),
  blanks_total     integer not null check (blanks_total > 0),
  correct_count    integer not null check (correct_count between 0 and blanks_total),
  duration_seconds integer not null check (duration_seconds between 0 and 10800),
  submitted_at     timestamptz not null default now(),
  constraint dictation_answers_len check (jsonb_array_length(answers) = blanks_total)
);
create index dictation_attempts_student_idx on public.dictation_attempts (student_id, submitted_at desc);
alter table public.dictation_attempts enable row level security;
grant select, insert, update, delete on public.dictation_attempts to service_role;   -- không grant anon/authenticated

create or replace function public.edit_exam_group(payload jsonb) ...   -- chép bản phase 01, thêm:
  --   dictation_template = nullif(btrim(v_group ->> 'dictation_template'), '')
```

### Edge contracts (`verify_jwt = false`, identity như họ `practice-*`)

| Function | Body | Trả về | Lỗi |
|---|---|---|---|
| `dictation-start` (sửa) | như cũ | group thêm `markedText`, `blankSource`; (bỏ nhu cầu client tự đục) | như cũ; lọc `is_disabled = false` |
| `dictation-submit` (MỚI) | `{identityToken, examId, groupId, answers: string[], blankCount, durationSeconds}` | `{attemptId, markedText, answers, correct: boolean[], correctCount, blanksTotal, durationSeconds, submittedAt}` | 400 dạng sai (mỗi chuỗi ≤ 100 ký tự, mảng ≤ 300) · 403 identity · 404 `exam_unavailable` (không tồn tại/ẩn/không phải Part 1–4/không transcript) · 409 `dictation_changed` |
| `dictation-history` (MỚI) `?action=list` | `{identityToken, page?}` | `{attempts: {id, examId, examTitle, part, orderIndex, correctCount, blanksTotal, durationSeconds, submittedAt}[], page, pageSize: 20, total}` (`range` + `count: 'exact'`) | 403 |
| `dictation-history?action=detail` | `{identityToken, attemptId}` | như response `dictation-submit` + `examTitle`, `audioPath` ký mới (nghe lại) | 403 gộp (không phải của em / không tồn tại) |

`_shared/dictation-review-payload.ts` (MỚI): dựng payload chi tiết từ một hàng `dictation_attempts` (chấm lại từ snapshot bằng
`parseMarkedText` + `normalizeAnswer`) — dùng chung `dictation-submit`, `dictation-history/detail`, và phase 05 (GV).
`delete-exam` (function + `scripts/delete-exam.ts`): đếm thêm `dictation_attempts` → 409 `has_dictation_attempts`.

### Frontend

```
/dictation                      Dictation (route cũ) ─ TabBar ["Luyện nghe", "Lịch sử"] → "Lịch sử" = navigate('/dictation/history')
/dictation/:examId              chọn group → DictationDoing
/dictation/history              DictationHistoryPage (MỚI)  ← dictationHistoryList(page) + NumericPagination (phase 02)
/dictation/history/:attemptId   DictationAttemptPage (MỚI)  ← dictationHistoryDetail → DictationResultView
DictationDoing: DictationPlayer(<audio controls>) + ClozeTranscript(markedText, answers, result?) + [Nộp bài]
DictationResultView (dùng chung sau nộp / lịch sử / GV phase 05): "Đúng x/y ô" · thời gian · ClozeTranscript read-only tô màu + đáp án
```
- React Router xếp hạng segment tĩnh (`history`) trên động (`:examId`) → `/dictation/history` không bị hiểu là examId.
  `student-breadcrumbs.ts`: thêm `/dictation/history` (Luyện nghe điền từ › Lịch sử) ĐẶT TRƯỚC `/dictation/:examId`, và
  `/dictation/history/:attemptId` (… › Lịch sử › {examTitle}); cập nhật kỳ vọng trong `verify-breadcrumbs.ts`.

## Related Code Files

### Tạo
- `supabase/migrations/20260927090000_dictation_attempts.sql`
- `supabase/functions/dictation-submit/index.ts`, `supabase/functions/dictation-history/{index,list-action,detail-action}.ts`
- `supabase/functions/_shared/dictation-review-payload.ts`
- `src/lib/dictation/{seeded-rng,marked-text,resolve-dictation-cloze}.ts`
- `src/routes/{dictation-history,dictation-attempt}.tsx`
- `src/features/dictation/{dictation-history-api,use-dictation-history}.ts`, `components/{dictation-result-view,dictation-template-field}.tsx`
- `supabase/tests/dictation-attempts.sql` (+ npm `test:dictation`, `test:dictation:remote`), `scripts/verify-dictation-submit.ts` (+ npm `verify:dictation-submit`)

### Sửa
- `src/lib/dictation/blank-transcript.ts` (`normalizeAnswer` mới; bớt dòng sau khi tách), `scripts/verify-dictation-blanks.ts`
  (thêm: cùng groupId → cùng ô qua 2 lần gọi; groupId khác → khác; `parseMarkedText`/`clozeToMarkedText` khứ hồi; `validateTemplate`)
- `supabase/functions/dictation-start/index.ts`, `_shared/dictation-payload.ts` (select `dictation_template`; trả `markedText`)
- `supabase/functions/delete-exam/index.ts`, `scripts/delete-exam.ts`, `scripts/verify-delete-exam.ts`
- `supabase/functions/edit-exam/{read-exam-action,save-group-action,validate-group-edit}.ts` (validate: ngoặc cân, không lồng, không rỗng, Part 5–7 phải null)
- `src/features/teacher/edit/{edit-types,edit-api,group-dirty-state}.ts`, `components/group-passages-panel.tsx` (gắn `DictationTemplateField`)
- `src/features/dictation/{use-dictation-flow,dictation-api,dictation-types}.ts`, `components/{cloze-transcript,dictation-player}.tsx`, `src/routes/dictation.tsx`
- `src/features/exam/audio/use-audio-preload.ts` (timeout)
- `src/app.tsx` (2 route), `src/routes/student-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`
- `supabase/config.toml` (2 khối function), `supabase/tests/{edit-exam-group,schema-invariants}.sql`, `scripts/verify-dictation-fn.ts`, `scripts/verify-edit-exam.ts`
- `package.json`, `CLAUDE.md` (§4 bảng mới + cột, §8 dictation, §10)

## Implementation Steps

1. Lib: tách file, `seededRng`, `marked-text`, `resolveMarkedText`, `normalizeAnswer` mới + verify-dictation-blanks xanh.
2. Migration + `supabase/tests/dictation-attempts.sql` (CHECK Part 5–7 template bị chặn; answers length ≠ blanks_total bị chặn; RLS: `anon`/`authenticated` không select được).
   `edit-exam-group.sql`: lưu template, Part 5 có template → lỗi.
3. Edge: `dictation-start` trả `markedText`; `dictation-submit`; `dictation-history`; `_shared/dictation-review-payload.ts`; `delete-exam`. `deno check`.
   `verify-dictation-submit.ts`: chấm đúng hoa/thường/dấu câu; 409 khi template đổi giữa start và submit; 403 lượt em khác; đề ẩn → 404; lịch sử đúng thứ tự + phân trang.
4. Client làm bài: bỏ `checked`/nút kiểm tra ở `cloze-transcript.tsx`; parse `markedText`; Nộp bài → `DictationResultView`.
5. Lịch sử: 2 route + breadcrumb + verify-breadcrumbs.
6. GV: `DictationTemplateField` (chỉ Part 1–4) trong `group-passages-panel.tsx` — textarea, "Chép từ transcript", đếm ô, cảnh báo lệch; dirty-state + save payload.
7. Bug 1 + Bug 2 (KI 8).
8. `npm run build && npm run lint && npm run verify:offline && npm run test:dictation && npm run verify:dictation-fn && npm run verify:dictation-submit`.

## Todo List

- [x] Tách lib + seeded RNG + marked text + normalize mới
- [x] Migration cột template + bảng `dictation_attempts` + `edit_exam_group`
- [x] `dictation-start` trả `markedText`
- [x] `dictation-submit` + `dictation-history` + `_shared/dictation-review-payload.ts`
- [x] `delete-exam` đếm `dictation_attempts`
- [x] UI làm bài: bỏ nút kiểm tra, Nộp bài, kết quả
- [x] Lịch sử dictation (2 route, breadcrumb)
- [x] GV: trường mẫu đục lỗ
- [x] Bug `use-audio-preload` timeout + `refreshAudioUrls` một lần
- [x] SQL test + verify scripts + CLAUDE.md
- [ ] **Remote:** `supabase db push` + functions deploy + Vercel (hoãn)

## Success Criteria

```bash
npm run db:reset && npm run test:dictation && npm run test:edit-exam-group && npm run test:schema
npm run build && npm run lint && npm run verify:offline        # dictation-blanks + breadcrumbs + student-bundle
npm run verify:dictation-fn && npm run verify:dictation-submit && npm run verify:edit-exam && npm run verify:delete-exam
```
- Tay: GV ghi "The [meeting] was moved to [Friday]." → HS mở group đó thấy đúng 2 ô; gõ "MEETING" và "friday." → 2/2 đúng.
  Group không đánh dấu: mở, thoát, mở lại → cùng các ô; xoá localStorage + máy khác → vẫn cùng các ô.
  Không có nút kiểm tra trước khi nộp; nộp xong → có lượt ở `/dictation/history`; "Làm lại" → lượt thứ hai.
  Đổi đường dẫn audio thành file hỏng (DevTools) → báo lỗi một lần, không vòng lặp request (Network tab).
  Chặn mạng file audio ở practice Nghe → sau 15s nút Bắt đầu mở kèm cảnh báo.

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Đổi thuật toán/`rate` sau này âm thầm đổi bộ ô tự đục | Trung bình | Thấp | Snapshot trong lượt; test khoá "cùng groupId → cùng ô" với fixture cố định (fixture đổi = test đỏ, buộc quyết định có ý thức) |
| Edge import `../../../src/lib` không bundle khi deploy | Thấp (đã có 3 tiền lệ chạy prod) | Cao | Lib thuần TS, không import alias `@/`; `deno check` từng function |
| GV sửa transcript quên template → dictation lệch nội dung | Trung bình | Thấp | Cảnh báo lệch ở trang sửa đề |
| 03 ∥ 04 xung đột file | Thấp | Thấp | Không chung file ngoài `package.json`/`CLAUDE.md`/`supabase/config.toml` (03 không đụng config) — PR sau rebase; timestamp migration khác nhau, đặt lại theo giờ merge |
| `answers` jsonb khổng lồ (lạm dụng endpoint ghi mở) | Thấp | Thấp | Kẹp ≤ 300 phần tử × ≤ 100 ký tự ở Edge + CHECK độ dài = `blanks_total` ở DB |

## Security Considerations

- `dictation-submit` là endpoint GHI thứ hai cho người cầm token định danh: phanh = token roster (`resolveIdentity`, `studentId` không từ body)
  + giới hạn kích thước + đề không ẩn + group Part 1–4 thuộc đúng `examId`. Không `anon` grant trên bảng.
- `dictation-start` vẫn không đọc bảng `questions` (không `correct_answer`/`explanation` trong function).

## Triển khai remote (hoãn)

```bash
supabase db push                                          # 20260927090000 (đổi timestamp nếu merge sau 03)
supabase functions deploy dictation-start dictation-submit dictation-history edit-exam delete-exam
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run test:dictation:remote && npm run test:edit-exam-group:remote
```

## Next Steps

- Phase 05 dùng `dictation_attempts` + `_shared/dictation-review-payload.ts` + `DictationResultView` cho trang học viên của GV.
