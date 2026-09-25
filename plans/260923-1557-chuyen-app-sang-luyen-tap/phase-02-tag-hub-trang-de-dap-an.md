# Phase 02 — Tag + hub (tìm, lọc, phân trang 20) + trang đề + tab đáp án

## Context Links

- [plan.md](plan.md) · [brainstorm A3, B4, "Trang đề (ảnh 3)", D1–D3](../reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md)
- Hub hiện tại: `supabase/functions/practice-hub/index.ts`, RPC `practice_hub_exam_parts`
  (`supabase/migrations/20260923090000_practice_hub_exam_parts.sql`), `src/features/practice/components/practice-hub-view.tsx`
- Trang đề hiện tại: `src/features/practice/components/practice-exam-detail.tsx` (TabBar "Luyện tập/Lịch sử", `meta` "Đã luyện N lượt"),
  `exam-practice-history.tsx` (bảng lượt theo đề, gọi `practice-history?action=list&examId`)
- Máy trạng thái: `src/features/practice/use-practice-flow.ts` (màn `hub/exam-detail/picking/doing/review`),
  `use-practice-identity.ts` (403 → form nhập tên tại chỗ), `src/routes/practice.tsx`
- Payload đáp án có sẵn: `_shared/exam-payload.ts` `fetchExamForReview`, `_shared/signed-urls.ts` `signMediaPaths`
- Hiển thị đáp án có sẵn: `src/features/result/components/review-group-card.tsx`, `review-question-card.tsx`
- Dictation liệt kê đề qua hub: `src/features/dictation/use-dictation-flow.ts:103`, `components/dictation-exam-picker.tsx`
- Sửa đề: `src/routes/teacher/edit-exam.tsx`, danh sách đề `src/features/teacher/components/exam-row.tsx`, `use-exams.ts` (phase 01)
- Guard: `scripts/verify-postgrest-row-cap.ts`, `scripts/verify-breadcrumbs.ts`, `supabase/tests/schema-invariants.sql`
- Gotcha: `ui/button.tsx` không `forwardRef` → trigger Radix `asChild` dùng `buttonVariants()` thẳng

## Overview

- **Priority:** P1 · **Status:** ✓ DONE local (commit a012bbb, verified offline/all) · **Effort:** 8h · **Phụ thuộc:** 01
- ✓ Bảng `tags` + `exam_tags`, seed TOEIC + ETS 2020…2026; GV gán tag ở trang sửa đề (combobox, gõ tên mới = tạo).
- ✓ Hub HS viết lại: thanh tag (chọn MỘT) trên cùng, ô tìm theo tên đề, phân trang số 20 đề/trang SERVER-SIDE.
- ✓ Trang đề (ảnh 3): tag, tiêu đề, thông tin (thời gian, số part, số câu), tab "Thông tin đề" / "Đáp án/transcript",
  bảng "Kết quả làm bài của bạn" (CHỈ lượt luyện tập), tab dưới "Luyện tập" / "Làm full test". KHÔNG số người đã luyện (B4), KHÔNG Thảo luận.
- ✓ Tab đáp án: Edge Function mới, gate `identityToken` + `is_disabled = false`.
- **Deviation:** back button trên trang đề drops tag/q/page filters (tái dùng); dictation filters dùng local state không URL.
- **Remote deployment:** hoãn.

## Key Insights

1. **Row cap:** lọc tag + tìm + đếm + gộp parts phải ở MỘT RPC (`practice_hub_page`) trả ≤ 20 hàng + `total_count`
   (window `count(*) over ()`). Thay hẳn `practice_hub_exam_parts` (drop). Không `.from('questions')` cắt ngang đề trong Edge.
2. **Trang đề phải tự tải được theo `examId`** — bookmark `/practice/:examId` không còn tìm được đề trong
   danh sách hub (hub giờ chỉ có trang hiện tại). ⇒ Edge Function mới `practice-exam` action `detail`.
   Cùng function action `answers` (tiền lệ: `practice-history` hai action). KHÔNG nhét vào `practice-hub` (danh sách ≠ chi tiết).
3. **Bảng "Kết quả làm bài của bạn" = `exam-practice-history.tsx` hiện có** (`practice-history?action=list&examId`) — tái dùng,
   không endpoint mới. Phase 03 thêm cột thời gian + link "Xem chi tiết".
4. **URL giữ trạng thái hub:** `/practice?tag=<uuid>&q=<text>&page=<n>` qua `useSearchParams` — back/forward + bookmark đúng.
   Ô tìm debounce 300ms, đổi tag/q → về `page=1`. Trang vượt `total` (rỗng mà page>1) → thay URL về page 1.
5. **Dictation dùng CHUNG hub** để liệt kê đề → phải đổi cùng phase, không thì dictation chỉ thấy 20 đề đầu.
   Thêm `listeningOnly` vào RPC/body (dictation chỉ cần đề có audio); `dictation-exam-picker` tái dùng thanh tag + tìm + phân trang.
   Đây là lý do phase 04 phải bắt đầu SAU phase 02.
6. **Tag toàn cục, không `created_by`** — một GV, signup tắt (§9), `authenticated` = GV. Unique theo `lower(name)`.
   Tạo tag trùng tên khác hoa/thường → 23505 → client refetch rồi dùng tag có sẵn (không báo lỗi).
7. **Hiển thị đáp án tái dùng `ReviewGroupCard`** thêm prop `mode: 'review' | 'answer-key'` (mặc định `review`):
   `answer-key` ẩn trạng thái "Bạn chọn/Bỏ qua", chỉ hiện đáp án đúng + giải thích + transcript + audio `controls`.
   KHÔNG viết bộ render thứ hai (DRY).
8. **Identity 403** ở hub/trang đề: tách phần xử lý `IdentityExpiredError` → form nhập tên tại chỗ từ `use-practice-identity.ts`
   thành hook dùng chung `use-identity-expiry.ts` (hành vi y cũ: xoá token, hiện `IdentifyForm`, không đá về `/`).
9. Thời gian trên trang đề = `FULL_TEST_SECONDS = 7200` (hằng mới ở `src/lib/toeic-constants.ts`; phase 03 dùng cho đồng hồ).
   Số part = `parts.length`, số câu = `question_count` từ RPC/detail.

## Requirements

- HS: hub lọc đúng một tag hoặc "Tất cả"; tìm không phân biệt hoa/thường theo tiêu đề (có dấu tiếng Việt giữ nguyên);
  20 đề/trang, nút số trang + ‹ ›; thẻ đề: tiêu đề, tag, chip part Nghe/Đọc, số câu.
- Trang đề: info + 2 tab trên; tab đáp án tải LƯỜI (chỉ khi mở tab); đề `is_disabled` → thông báo tại chỗ "Đề không còn mở".
- GV: trang sửa đề có khối "Tag" (chip + combobox), danh sách đề hiện chip tag.
- Non-functional: hub ≤ 2 round-trip DB/lời gọi; file < 200 dòng; không dependency mới (Popover từ `radix-ui` có sẵn).

## Architecture

### Migration `20260925090000_exam_tags_and_hub_page.sql`

```sql
create table public.tags (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);
create unique index tags_name_ci_uniq on public.tags (lower(name));
create table public.exam_tags (
  exam_id uuid not null references public.exams (id) on delete cascade,
  tag_id  uuid not null references public.tags (id)  on delete cascade,
  primary key (exam_id, tag_id)
);
create index exam_tags_tag_idx on public.exam_tags (tag_id);
insert into public.tags (name) values ('TOEIC'), ('ETS 2020'), ('ETS 2021'), ('ETS 2022'),
  ('ETS 2023'), ('ETS 2024'), ('ETS 2025'), ('ETS 2026') on conflict do nothing;

alter table public.tags enable row level security;
alter table public.exam_tags enable row level security;
grant select, insert on public.tags to authenticated;
grant select, insert, delete on public.exam_tags to authenticated;
grant all on public.tags, public.exam_tags to service_role;
create policy "GV doc/them tag" on public.tags for all to authenticated using (true) with check (true);
create policy "GV gan tag cho de cua minh" on public.exam_tags for all to authenticated
  using (exists (select 1 from public.exams e where e.id = exam_id and e.created_by = (select auth.uid())))
  with check (exists (select 1 from public.exams e where e.id = exam_id and e.created_by = (select auth.uid())));

drop function public.practice_hub_exam_parts(uuid[]);
create function public.practice_hub_page(
  p_tag_id uuid, p_query text, p_listening_only boolean, p_limit integer, p_offset integer)
returns table (id uuid, title text, tags jsonb, parts smallint[], has_listening boolean,
               question_count integer, total_count bigint)
language sql stable security definer set search_path = ''
-- base: exams where not is_disabled
--   and (p_tag_id is null or exists exam_tags match)
--   and (p_query rỗng or title ilike '%'||escape(p_query)||'%' escape '\')   -- escape \ % _
-- agg: question_groups gộp parts + bool_or(audio_url is not null) cho exam trong base
-- lọc p_listening_only; tags = jsonb_agg({id,name} order by name); question_count = count(questions)
-- order by created_at desc, id; limit least(p_limit, 50) offset greatest(p_offset, 0)
;
revoke all on function public.practice_hub_page(uuid, text, boolean, integer, integer) from public, anon, authenticated;
grant execute on function public.practice_hub_page(uuid, text, boolean, integer, integer) to service_role;
```

### Edge Function contracts

| Function | Body | Trả về | Lỗi |
|---|---|---|---|
| `practice-hub` (sửa) | `{identityToken, page?: 1..1000 = 1, tagId?: uuid\|null, q?: string ≤100, listeningOnly?: boolean}` | `{studentName, tags: {id,name}[], exams: {id,title,tags,parts,hasListening,questionCount}[], page, pageSize: 20, total}` | 400 body sai · 403 `rejectIdentity()` |
| `practice-exam` (MỚI, `verify_jwt=false`) `?action=detail` | `{identityToken, examId}` | `{exam: {id,title,tags,parts,hasListening,questionCount}}` | 403 identity · 404 `exam_unavailable` (không tồn tại HOẶC `is_disabled` — gộp) |
| `practice-exam?action=answers` | `{identityToken, examId}` | `{groups: ReviewGroup[] (image_path/audio_path đã ký), questions: ReviewQuestion[] + correct_answer, explanation}` | như trên |

`tags` của hub: `select id, name from tags order by name` (≤ vài chục hàng, không phân trang). `practice-exam` KHÔNG gọi
`assertNoSecretsInPayload` (chứa đáp án chủ đích — A3); comment đầu file ghi lý do. `studentId` luôn từ `resolveIdentity`.

### Frontend

```
/practice            routes/practice.tsx (viết lại)  ← useSearchParams {tag,q,page}
  └─ PracticeHubView  TagFilterBar · ExamSearchInput · lưới ExamCard · NumericPagination
/practice/:examId    routes/practice-exam.tsx (MỚI)  ← usePracticeExamPage(examId) + usePracticeFlow(exam)
  ├─ screen=detail   PracticeExamDetail
  │    ├─ header: chip tag · tiêu đề · "120 phút · N part · M câu"
  │    ├─ TabBar ["Thông tin đề", "Đáp án/transcript"]
  │    │    ├─ ExamInfoTab: ExamPracticeHistory ("Kết quả làm bài của bạn") + TabBar ["Luyện tập","Làm full test"]
  │    │    │     ├─ Luyện tập: chọn part (PartToggle hiện có) → màn picking (PartPicker preset)
  │    │    │     └─ Làm full test: mô tả + nút Bắt đầu (phase 03 bỏ chọn giờ)
  │    │    └─ ExamAnswersTab (tải lười) → ReviewGroupCard mode="answer-key" theo part
  ├─ screen=picking/doing/review   (giữ component hiện có)
```
- `usePracticeFlow` bỏ màn `loading/identify/hub/exam-detail`; khởi tạo từ `exam` đã tải (`detail`). `backToHub` → `navigate('/practice')`.
- `src/components/numeric-pagination.tsx` presentational (phase 05 dùng lại cho GV) — KHÔNG import `features/*`.
- Teacher: `src/features/teacher/use-exam-tags.ts` (`useTags`, `useCreateTag`, `useAddExamTag`, `useRemoveExamTag`) +
  `components/exam-tag-editor.tsx` (chip × + Popover combobox; Enter với tên chưa có → tạo rồi gán). `useExams` embed
  `exam_tags(tags(id,name))` cho chip ở `exam-row.tsx`.

## Related Code Files

### Tạo
- `supabase/migrations/20260925090000_exam_tags_and_hub_page.sql`
- `supabase/functions/practice-exam/{index,detail-action,answers-action}.ts`
- `src/routes/practice-exam.tsx`
- `src/features/practice/practice-exam-api.ts` (detail/answers — `practice-api.ts` đã 163 dòng)
- `src/features/practice/use-practice-hub-page.ts`, `use-practice-exam-page.ts`, `use-identity-expiry.ts`
- `src/features/practice/components/{tag-filter-bar,exam-search-input,exam-info-tab,exam-answers-tab}.tsx`
- `src/components/numeric-pagination.tsx`
- `src/features/teacher/use-exam-tags.ts`, `src/features/teacher/components/exam-tag-editor.tsx`
- `supabase/tests/exam-tags-and-hub-page.sql` (+ npm `test:hub-page`, `test:hub-page:remote`)

### Sửa
- `supabase/functions/practice-hub/index.ts` (contract mới, gọi `practice_hub_page`)
- `supabase/config.toml` (`[functions.practice-exam] verify_jwt = false` + comment gate)
- `src/app.tsx` (`/practice/:examId` → `PracticeExamPage`)
- `src/routes/practice.tsx`, `src/features/practice/{practice-api,practice-types,use-practice-flow,use-practice-identity}.ts`
- `src/features/practice/components/{practice-hub-view,practice-exam-detail,exam-practice-history}.tsx`
- `src/features/result/components/{review-group-card,review-question-card}.tsx` (prop `mode`)
- `src/features/dictation/{use-dictation-flow,dictation-types}.ts`, `components/dictation-exam-picker.tsx`
- `src/routes/teacher/edit-exam.tsx` (gắn `ExamTagEditor`), `src/features/teacher/{use-exams.ts,components/exam-row.tsx}`
- `src/lib/toeic-constants.ts` (`FULL_TEST_SECONDS`)
- `scripts/verify-practice-functions.ts` (hub: phân trang/lọc/tìm/listeningOnly; practice-exam detail/answers/403/404),
  `scripts/verify-dictation-fn.ts` (nếu gọi hub), `scripts/verify-rls.ts` + `verify-client-key-lockdown.ts` (anon không đọc/ghi `tags`, `exam_tags`),
  `supabase/tests/schema-invariants.sql` (allow-list bảng grant `authenticated` + `tags`, `exam_tags`; hàm mới chỉ `service_role`)
- `package.json`, `CLAUDE.md` (§4 tags, §8 tab đáp án, §10)

### Xoá
- Không file nào; `practice_hub_exam_parts` drop trong migration. `use-practice-identity.ts` còn gì thừa sau khi tách → xoá phần đó.

## Implementation Steps

1. Migration + `supabase/tests/exam-tags-and-hub-page.sql`: seed 8 tag; unique ci; RLS (GV A không gán tag cho đề GV B);
   `practice_hub_page` với 25 đề giả: trang 1 = 20, trang 2 = 5, `total_count = 25`; lọc tag; `q` chứa `%`/`_` không thành wildcard;
   `p_listening_only`; đề `is_disabled` không xuất hiện; `p_limit` > 50 bị kẹp.
2. `practice-hub` contract mới; `practice-exam` 2 action. `deno check`. Cập nhật `verify-practice-functions.ts`.
3. Frontend hub: `use-practice-hub-page.ts` (AbortController hủy request cũ khi params đổi), components, URL state.
4. Trang đề: route mới, `use-practice-exam-page.ts`, reshape `usePracticeFlow`, `ExamInfoTab`/`ExamAnswersTab`, prop `mode` ở review cards.
5. Dictation picker dùng hub có phân trang + `listeningOnly: true`.
6. Teacher: `use-exam-tags.ts`, `exam-tag-editor.tsx` trong `edit-exam.tsx` (giữ file < 200 dòng — khối tag là 1 dòng JSX), chip ở `exam-row.tsx`.
7. `npm run build && npm run lint && npm run verify:offline`; verify local.

## Todo List

- [x] Migration tags/exam_tags/seed + `practice_hub_page` + drop RPC cũ
- [x] SQL test `exam-tags-and-hub-page.sql`
- [x] `practice-hub` contract phân trang/lọc/tìm
- [x] `practice-exam` detail + answers
- [x] Hub UI: tag bar, tìm, phân trang, URL state
- [x] Trang đề: info, tab đáp án, bảng kết quả, tab Luyện tập/Làm full test
- [x] Dictation picker theo hub mới
- [x] GV: tag editor + chip tag danh sách đề
- [x] Verify scripts + schema-invariants + CLAUDE.md
- [ ] **Remote:** `supabase db push` + `supabase functions deploy` + Vercel (hoãn)

## Success Criteria

```bash
npm run db:reset && npm run test:hub-page && npm run test:schema && npm run test:rls-teacher
npm run build && npm run lint && npm run verify:offline      # row-cap + breadcrumbs + student-bundle xanh
npm run verify:practice-fn && npm run verify:dictation-fn && npm run verify:rls && npm run verify:lockdown
```
- Tay (local, ≥ 25 đề fixture): `/practice` trang 1 = 20 thẻ, trang 2 = còn lại; chọn "ETS 2024" → chỉ đề gắn tag đó; gõ một phần tên → lọc;
  back trình duyệt khôi phục đúng tag/q/page. `/practice/:examId` mở thẳng (bookmark) → đủ info; tab đáp án hiện đáp án + giải thích + transcript;
  GV ẩn đề → reload trang đề → "Đề không còn mở". `/dictation` thấy đủ mọi đề có audio qua phân trang.
- GV: gõ "ets 2027" + Enter → tag mới tạo + gán; gõ "toeic" → gán tag TOEIC có sẵn, không tạo trùng.

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Hub vượt row cap khi đếm/gộp | Thấp (RPC) | Cao | Một RPC, `limit` kẹp 50, `verify:row-cap` |
| `ilike` với input chứa `%`/`_` thành wildcard | Trung bình | Thấp | Escape trong RPC + test SQL |
| Reshape `usePracticeFlow` làm gãy luồng làm bài/nộp | Trung bình | Cao | Giữ nguyên màn `picking/doing/review` + component; chỉ đổi điểm vào/ra; `verify:practice-flow` |
| Dictation mất đề > 20 | Cao nếu quên | Trung bình | Bước 5 bắt buộc trong phase này |
| Tab đáp án payload lớn (200 câu + media ký) | Thấp | Thấp | Tải lười; ký media MỘT lần `signMediaPaths` |

## Security Considerations

- `practice-exam` chỉ phục vụ đề `is_disabled = false`; gộp "không tồn tại" và "đã ẩn" thành một lỗi (không dò được examId).
- `studentId` từ `identityToken`, không từ body. `anon` không đọc/ghi `tags`/`exam_tags` (không grant) — kiểm bằng `verify:lockdown`.
- Tag là metadata không nhạy cảm; HS đọc qua service_role trong Edge, không grant `anon`.

## Triển khai remote (hoãn)

```bash
supabase db push                                          # 20260925090000
supabase functions deploy practice-hub practice-exam      # practice-hub bản cũ gọi RPC đã drop → deploy NGAY sau push
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run test:hub-page:remote && npm run test:schema:remote
```

## Next Steps

- Mở khoá phase 03 (cột thời gian + "Xem chi tiết" trong `exam-practice-history.tsx`, tab "Làm full test" bỏ chọn giờ) và phase 04.
