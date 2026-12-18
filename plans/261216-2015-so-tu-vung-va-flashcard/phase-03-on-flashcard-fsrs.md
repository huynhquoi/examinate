# Phase 03 — Ôn flashcard FSRS

## Context Links
- [plan.md](plan.md) · [phase-01](phase-01-backend-so-tu.md) (bảng + function, `vocab-deck-access.ts`) · [phase-02](phase-02-luu-tu-va-trang-so-tu.md) (API client, `/vocab`, chip bộ)
- [research](../reports/researcher-261216-1958-ts-fsrs-va-boi-den-mobile.md) §1–§3 (API v6, gotcha `Date`, optimistic update)
- Hiện tại: `supabase/functions/student-home/home-stats.ts` + `index.ts`, `src/features/home/student-home-api.ts`,
  `src/routes/student-home.tsx`, `src/features/home/components/home-stats-card.tsx`, `scripts/verify-student-bundle.ts`,
  `supabase/functions/deno.json` (import map chỉ có supabase-js; code thật dùng specifier `npm:` inline)

## Overview
- Priority: P2. Status: completed (2026-12-18). Effort: 6.5h. Phụ thuộc: 02.
- Action `due` (lọc theo bộ) + `review` (FSRS-6 phía server), route `/vocab/review?deck=` (lật thẻ, phát âm, 4 nút có
  nhãn khoảng ôn, tổng kết phiên), ô trang chủ "Ôn hôm nay: N thẻ" (tổng mọi bộ). Runbook deploy cả plan.

## Key Insights
- API v6 nhận object: `scheduler.review({ card, grade, now })`, `scheduler.preview({ card, now })`. Card đọc từ DB
  phải có `Date` thật (`new Date(row.due_at)`), nếu không `SRSSchemaError`. Shape `preview().map` research chỉ dò
  được → đọc d.ts (`deno doc npm:ts-fsrs@6.0.1`) trước khi code.
- Cấu hình scheduler không lưu trong DB → MỘT module, cùng config mọi lần gọi: `DefaultScheduler({ version: 'FSRS-6' })`,
  giữ default (retention 0.9, fuzz tắt, bước học 1m/10m, bước học lại 10m). `now` LUÔN là đồng hồ server.
- Import inline `npm:ts-fsrs@6.0.1` (khớp `npm:aws4fetch@1.0.20`), KHÔNG sửa `deno.json`. Khởi tạo bằng top-level
  await trong `vocab/fsrs-scheduler.ts`, chỉ `due-action`/`review-action` import.
- **Bộ không đụng tới lịch:** FSRS theo thẻ, bộ chỉ là bộ lọc của `due`. Chuyển/xoá bộ không đổi lịch ôn. `due` dùng
  lại `resolveDeckFilter` của phase 01 (bộ em khác → 403 gộp; trả luôn `deckName`, không thêm truy vấn).
- **Chống chấm đúp:** client gửi `reps` nó đã thấy (từ `due`). Server: `row.reps !== reps` → 409; update thêm
  `.eq('reps', reps)` → 0 hàng → 409. Bắt được cả bấm đúp đồng thời LẪN gửi lại tuần tự sau timeout (chỉ "where reps
  = giá trị server vừa đọc" thì lần gửi lại tuần tự vẫn chấm lần 2). Client coi 409 = "đã chấm" → sang thẻ kế.
- **"Quên" không lặp lại trong phiên (đã chốt):** "Quên" → hẹn +1 phút ở server; client KHÔNG xếp lại thẻ. Hết lô →
  tổng kết → "Ôn tiếp" gọi `due` lại (cùng bộ), thẻ đã qua bước tự xuất hiện.
- **Ô trang chủ mở rộng `student-home`, không gọi thêm:** trang `/` đã gọi `student-home` một lần và đã qua
  `resolveIdentity`; thêm một head count có index chạy song song trong `Promise.all` của `loadHomeStats` — không thêm
  cold start, round-trip hay lần `resolveIdentity` thứ hai. Hệ quả: `student-home` mới đọc `vocab_cards` → `db push`
  PHẢI chạy trước khi deploy `student-home`, nếu không cả trang chủ 500.
- "Ôn hôm nay" = tổng `due_at <= now()` trên MỌI bộ — cùng định nghĩa với `due` không lọc, để số trên ô khớp phiên
  "Ôn ngay" (không `?deck`).
- Phát âm: `speechSynthesis` + `SpeechSynthesisUtterance` `lang = 'en-US'`, `cancel()` trước `speak()`; iOS cần cử chỉ
  người dùng (bấm nút là đủ); không có API → ẩn nút.

## Requirements
**Hợp đồng** (thêm vào function `vocab`, cùng gate):

| action | input | 200 | lỗi |
|---|---|---|---|
| `due` | `deck?` (UUID bộ \| `'uncategorized'` \| vắng = tất cả) | `{ cards: DueCard[], totalDue, deckName }` (tối đa 50, `due_at` tăng dần; `deckName` null khi không lọc theo một bộ) | 400; 403 bộ em khác |
| `review` | `cardId`, `rating` (số nguyên 1–4), `reps` (số nguyên ≥ 0) | `{ card: { id, dueAt, state, reps, intervalSeconds } }` | 400; 403 (của em khác/không có); 409 `review_conflict` |

`DueCard = { id, word, meaning, contextSentence, deckId, state, reps, previews: [{ rating: 1|2|3|4, intervalSeconds }] }`.

**Client:**
- `/vocab/review?deck=<id|uncategorized>` (vắng = mọi bộ): tiêu đề "Ôn tập · <tên bộ | Chưa phân loại | Tất cả>"; tải
  (spinner) → trống ("Không có thẻ đến hạn" + link `/vocab`) → mặt trước (từ + nút loa + "Lật thẻ", phím Space) → mặt
  sau (nghĩa hoặc "Chưa có nghĩa", câu ngữ cảnh tô từ bằng `highlightWord`) + 4 nút Quên/Khó/Được/Dễ kèm nhãn khoảng
  ôn (phím 1–4), khoá khi đang gửi → tổng kết (số thẻ, đếm theo mức, "Ôn tiếp" khi `due` cùng bộ còn thẻ, "Về sổ từ").
- Nhãn: `formatReviewInterval(seconds)` → "1 phút", "10 phút", "3 giờ", "8 ngày", "2 tháng", "1,5 năm".
- `/vocab`: nút "Ôn tập (N)" theo bộ đang lọc → `/vocab/review?deck=…` (N = `dueCount` từ `deck-list`; "Tất cả" → không `?deck`).
- Trang chủ: ô "Ôn hôm nay: N thẻ" (tổng mọi bộ) + nút "Ôn ngay" → `/vocab/review`; N = 0 → "Không có thẻ đến hạn" + link
  "Mở sổ từ".
- 403 trong phiên → thông báo tại chỗ (không xoá token). Không TanStack Query.

## Architecture
```
/vocab/review?deck= ─ useVocabReviewSession(deck) ─▶ vocabDue(deck) ─▶ vocab {action:'due', deck}
      due-action: resolveDeckFilter(me, deck) ─ bộ em khác ─▶ 403
                  select … where student_id = me [and deck filter] and due_at <= now() order by due_at limit 50 (+ head count)
                  previews = previewIntervals(toCard(row), now)
   lật thẻ ─▶ bấm rating ─▶ vocabReview(cardId, rating, reps) ─▶ vocab {action:'review'}
      review-action: select row by id ─ !row | row.student_id ≠ me ─▶ 403
                     row.reps ≠ reps ─▶ 409
                     { card: next } = scheduler.review({ card: toCard(row), grade: rating, now })
                     update fromCard(next) + updated_at where id, student_id, reps = reps ─ 0 hàng ─▶ 409
   200 | 409 ─▶ thẻ kế; hết lô ─▶ tổng kết ─ "Ôn tiếp" ─▶ due(deck) lại
/ (trang chủ) ─▶ student-home ─ loadHomeStats: + head count vocab_cards due_at <= now() (mọi bộ) ─▶ stats.vocabDue
```
```ts
// supabase/functions/vocab/fsrs-scheduler.ts (sketch)
import { DefaultScheduler } from 'npm:ts-fsrs@6.0.1'
const scheduler = await DefaultScheduler({ version: 'FSRS-6' })
export const toCard = (r: Row) => ({ cardId: r.id, dueAt: new Date(r.due_at), stability: r.stability,
  difficulty: r.difficulty, state: r.state, scheduleStatus: r.schedule_status,
  lastReviewAt: r.last_review_at ? new Date(r.last_review_at) : null, reps: r.reps, lapses: r.lapses,
  scheduledDays: r.scheduled_days, learningStep: r.learning_step })
// fromCard(next) -> snake_case patch with ISO strings; previewIntervals(row, now); reviewRow(row, rating, now)
```

## Related Code Files
**Tạo**
- `supabase/functions/vocab/fsrs-scheduler.ts` — scheduler duy nhất, `toCard`/`fromCard`/`previewIntervals`, giữ `FSRS_COLUMNS`
- `supabase/functions/vocab/due-action.ts`, `review-action.ts`
- `src/features/vocab/format-review-interval.ts` — giây → nhãn tiếng Việt
- `src/features/vocab/review-ratings.ts` — hằng số mức chấm 1–4 (thêm ngoài plan: tách khỏi component, tránh cảnh báo fast-refresh)
- `src/features/vocab/speak-word.ts` — `canSpeak()`, `speakWord(word)`
- `src/features/vocab/use-vocab-review-session.ts` — hàng đợi, lật, gửi, đếm, tải lại cùng bộ
- `src/features/vocab/components/flashcard.tsx`, `review-rating-buttons.tsx`, `review-session-summary.tsx`
- `src/features/vocab/components/vocab-counts-bar.tsx` — dòng đếm + nút "Ôn tập (N)" (thêm ngoài plan: giữ `routes/vocab.tsx` < 200 dòng)
- `src/features/home/components/home-vocab-review-card.tsx` — ô trang chủ
- `src/routes/vocab-review.tsx` — trang `/vocab/review` (đọc `?deck=`)
- `scripts/verify-vocab-review-fn.ts` — verify FSRS + lọc bộ + 409 + 403 + ô trang chủ (dùng `scripts/lib/vocab-fixtures.ts`)

**Sửa**
- `supabase/functions/vocab/index.ts` — `ACTIONS` thêm `due`, `review`; body type thêm `rating`, `reps`
- `supabase/functions/vocab/vocab-input.ts` — validate `rating`/`reps`
- ~~`supabase/functions/vocab/vocab-card-row.ts` — `COLUMNS` thêm cột FSRS~~ → KHÔNG sửa: cột FSRS nằm ở `FSRS_COLUMNS`
  trong `fsrs-scheduler.ts`, list thẻ không cần cột FSRS
- `supabase/functions/student-home/home-stats.ts` — `vocabDue` (head count, cùng `Promise.all`)
- `src/features/home/student-home-api.ts` — `HomeStats.vocabDue: number`
- `src/routes/student-home.tsx` — đặt ô ôn tập vào lưới đầu trang
- `src/features/vocab/vocab-api.ts` + `vocab-types.ts` — `vocabDue(deck?)`, `vocabReview`, `DueCard`
- `src/routes/vocab.tsx` — nút "Ôn tập (N)" theo bộ đang lọc
- `src/app.tsx` — `<Route path="/vocab/review" … />`
- `src/routes/student-breadcrumbs.ts` — `/vocab/review`: `[{ static 'Sổ từ vựng', to: '/vocab' }, { static 'Ôn tập' }]`
- `scripts/verify-breadcrumbs.ts`, `scripts/verify-vocab-text.ts` (nhãn khoảng ôn)
- `scripts/verify-student-bundle.ts` — thêm `want`: đóng bao tĩnh của `main.tsx` không import `ts-fsrs`/`npm:ts-fsrs`
- `package.json` — `verify:vocab-review-fn`, nối vào `verify:all`
- `docs/deployment.md` — mục sổ từ: `student-home` đọc `vocab_cards` → deploy sau `db push`; runbook bên dưới
- `README.md` — một gạch đầu dòng tính năng (sổ từ + bộ từ + FSRS phía server)

## Implementation Steps
1. Đọc d.ts `ts-fsrs@6.0.1` (`deno doc npm:ts-fsrs@6.0.1` ở scratch dir) — chốt shape `preview()`, kiểu `Grade`.
2. `fsrs-scheduler.ts`; `due-action.ts` (dùng `resolveDeckFilter`); `review-action.ts` (thứ tự ở Architecture); nối
   `index.ts`, input, row. Comment một dòng ở `.eq('reps', …)` (chống chấm đúp) và ở `toCard` (Date thật).
3. `deno check supabase/functions/vocab/index.ts`, `deno lint`; `npx supabase functions serve`.
4. `scripts/verify-vocab-review-fn.ts`, case:
   - `due`: chỉ thẻ đến hạn của em A (không lẫn em B, không lẫn thẻ chưa đến hạn); thẻ mới có mặt; `previews` đủ 4,
     rating 1..4, khoảng tăng dần Quên ≤ Khó ≤ Được ≤ Dễ; Được trên thẻ mới ≈ 600s; Dễ ≥ 1 ngày
   - lọc bộ: `deck=<A1>` chỉ thẻ bộ A1 + `deckName` đúng; `deck='uncategorized'` chỉ thẻ `deckId` null; `deck` = bộ em
     B → 403; `deck` sai định dạng → 400
   - `review` Được trên thẻ mới → `state` 1, `reps` 1, hẹn ≈ +10 phút, không còn trong `due`
   - admin lùi `due_at` về quá khứ, Được lần nữa → `state` 2, `scheduled_days` ≥ 1; Quên trên thẻ `state` 2 →
     `lapses` +1, `state` 3; đọc hàng thấy `stability` > 0, `last_review_at` có giá trị (round-trip không lỗi)
   - chuyển thẻ đã ôn sang bộ khác (`update {deckId}`) → cột FSRS y nguyên, `due` của bộ mới thấy thẻ khi đến hạn
   - 409: `reps` cũ → 409; 2 review song song cùng `reps` → đúng 1 × 200 + 1 × 409, `reps` chỉ tăng 1
   - 403: em A review thẻ em B, thẻ không tồn tại → 403, thẻ B không đổi
   - 400: rating 0 / 5 / `'3'` / 2.5; `reps` thiếu / âm; `cardId` không phải UUID
   - giới hạn: 55 thẻ đến hạn → `cards` 50, `totalDue` 55
   - `student-home`: `stats.vocabDue` = tổng thẻ đến hạn của A trên mọi bộ (kể cả chưa phân loại), không tính của B
5. `home-stats.ts` + kiểu client + `home-vocab-review-card.tsx` + `student-home.tsx`.
6. `format-review-interval.ts` + case trong `verify-vocab-text.ts`; `speak-word.ts`.
7. Hook phiên + 3 component + `routes/vocab-review.tsx`; route, breadcrumb, `verify-breadcrumbs.ts`; nút ở `/vocab`.
8. Guard `verify-student-bundle.ts`; `package.json`.
9. Thử desktop: ôn 3 thẻ của một bộ (`?deck=`), rồi "Tất cả"; bấm đúp nút "Được" (1 lần chấm); phím 1–4/Space; loa;
   ô trang chủ đổi số sau phiên.
10. Docs (deployment.md, README). Commit tách: `feat: lịch ôn FSRS cho sổ từ`, `feat: trang ôn flashcard theo bộ`,
    `feat: ô ôn tập ở trang chủ`, `docs: runbook deploy sổ từ`. KHÔNG trailer `Co-Authored-By`.

## Todo List
- [x] Chốt shape API ts-fsrs từ d.ts
- [x] `fsrs-scheduler.ts` + `due` (lọc bộ) + `review`
- [x] `verify-vocab-review-fn.ts`
- [x] `student-home` `vocabDue` + ô trang chủ
- [x] Nhãn khoảng ôn + phát âm + verify offline
- [x] `/vocab/review?deck=` + route + breadcrumb + nút theo bộ ở `/vocab`
- [x] Guard `ts-fsrs` ngoài bundle học viên
- [x] Docs + runbook deploy

## Success Criteria
- `npm run verify:vocab-review-fn` + `npm run verify:vocab-fn` xanh (khi `functions serve` chạy).
- `npm run verify:offline` xanh (gồm `verify:student-bundle` có guard `ts-fsrs`, `verify:breadcrumbs`, `verify:vocab-text`).
- `deno check supabase/functions/vocab/index.ts supabase/functions/student-home/index.ts` sạch;
  `npm run typecheck && npm run lint` sạch.
- `grep -rn "ts-fsrs" src package.json` → 0.
- `npm run verify:all` xanh. Sau deploy: `npm run verify:all:remote` xanh, `supabase functions list` đủ 16.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| ts-fsrs v6 mới (6.0.0 → 6.0.1), API đổi ở bản vá | TB / TB | Pin chính xác `6.0.1`; verify round-trip bắt lệch |
| Supabase Edge Runtime hosted chưa thử `npm:ts-fsrs` (research chỉ thử Deno local) | Thấp / Cao | Local `functions serve` dùng cùng runtime; smoke prod gọi `due` ngay sau deploy; rollback = deploy lại bản cũ |
| `student-home` deploy trước `db push` → trang chủ 500 | TB / Cao | Runbook ghi thứ tự; `db push` là bước đầu |
| Cold start nặng do top-level await | Thấp / Thấp | Thư viện JS thuần, khởi tạo một lần mỗi isolate |
| `speechSynthesis` không có giọng en-US trên một số máy Android | TB / Thấp | Thiếu API → ẩn nút; có API mà không giọng → im lặng, không lỗi |

## Security Considerations
- `now` chỉ từ server; client không gửi thời gian. `rating`/`reps` kiểm số nguyên chặt.
- 403 gộp cho thẻ/bộ em khác; `studentId` chỉ từ token; update kèm `.eq('student_id', me)`.
- `ts-fsrs` chỉ chạy server, không vào bundle học viên (guard).

## Kết quả
- Kiểm chứng (2026-12-18): `typecheck` + `lint` sạch (0 lỗi, 4 cảnh báo cũ); `deno check` + `deno lint` vocab/student-home
  sạch; `verify:vocab-review-fn` (gồm ca mới: `now`/`dueAt` client gửi bị bỏ qua), `verify:vocab-fn`,
  `verify:vocab-deck-fn`, `verify:offline` (guard ts-fsrs có đối chứng), `grep ts-fsrs src package.json` rỗng,
  `verify:all` xanh. E2E desktop local trên bản cuối: 34/34 (ô trang chủ, ôn theo bộ, phím Space/1–4, focus khi lật/sang
  thẻ, bấm đúp = 1 lần chấm, 409 không cộng tổng kết, loa + Space trên nút loa, Ôn tiếp, trạng thái trống/lỗi, 403 giữ
  token, 390px không tràn).
- `npm:ts-fsrs@6.0.1` chạy được trên edge runtime local 1.74.2.
- Một lần chạy chuỗi `verify:all` dừng ở ca ngoài phạm vi: `verify-edit-exam` "action lạ" nhận 504 do edge runtime
  local báo "user body write aborted"; `edit-exam` không đổi trên nhánh. Chạy riêng 3/3 + cả chuỗi xanh; ghi trong
  `evidence/phase-03/`.
- Review (`plans/reports/reviewer-261218-1643-phase-03-on-flashcard-fsrs.md`): 8.6 → 9/10 sau sửa, SEALED, 0 critical.
- Lệch so với plan (có chủ đích):
  1. `FSRS_COLUMNS` đặt trong `fsrs-scheduler.ts` thay vì thêm vào `CARD_COLUMNS` của `vocab-card-row.ts` (list không
     cần cột FSRS; `vocab-card-row.ts` không sửa).
  2. Thêm `vocab-counts-bar.tsx` (dòng đếm + nút Ôn tập, giữ `routes/vocab.tsx` < 200 dòng) và `review-ratings.ts`
     (hằng số mức, tránh cảnh báo fast-refresh).
  3. `HomeStats.vocabDue` tuỳ chọn ở client: student-home cũ → ẩn ô, không lỗi; ô trang chủ là dải ngang cuối lưới đầu trang.
  4. Nhãn Khó thẻ mới là "6 phút" (330s, FSRS-6 mặc định).
  5. Sửa sau review: 409 sang thẻ kế nhưng không cộng tổng kết; tổng kết phân biệt đang kiểm / kiểm lỗi / hết thẻ; thẻ nhận
     focus khi lật và sang thẻ mới; phím tắt bỏ qua khi focus ở nút/link/ô nhập.
  6. GIỮ import tĩnh + top-level await `ts-fsrs` cho mọi action `vocab` (import động có thể bị bỏ khỏi bundle khi deploy).
     Giảm thiểu: smoke ôn 1 thẻ ngay sau deploy + rollback theo runbook.
  7. `CLAUDE.md` §4 ghi bất biến chấm ôn: rating + reps, đồng hồ server, compare-and-set reps → 409, `ts-fsrs` ngoài bundle HS.
- Còn lại (mức thấp, chấp nhận): tổng kết khi kiểm thẻ còn lại lỗi không có nút thử lại (F5 là được). Chưa QA iPhone/Android
  thật cho màn ôn: làm trong smoke sau deploy theo runbook (user chọn commit trước; phần nhạy thiết bị là bôi đen, đã QA ở
  Phase 02).

## Triển khai (máy cá nhân của user, MỘT đợt)
**Điều kiện tiên quyết:** backlog B2 (plan `261208-1612`, PR #5/#6/#8/#9) đã deploy theo runbook của nó VÀ ổn định:
smoke B2 bước 9 đạt, `npm run verify:all:remote` xanh, không có lỗi audio/ảnh/upload nào được báo sau đó. Chưa đạt →
KHÔNG chạy mục này. Phase 02 phải có "Kết quả QA thiết bị" đạt.
```bash
git pull && npm ci                                  # main đã merge feat/vocab-flashcard, CI xanh
psql "$SUPABASE_DB_URL" -c 'select version()'       # từ .env.db-remote; phải PostgreSQL ≥ 15 (set null theo cột)
supabase db push                                    # 20261216090000_vocab_cards — TRƯỚC mọi function
supabase functions deploy vocab student-home practice-submit practice-history teacher-attempt-detail dictation-history
vercel --prod --token "$VERCEL_ACCESS_TOKEN"        # frontend sau function: payload mới chỉ THÊM field
supabase functions list --project-ref "$SUPABASE_PROJECT_REF"   # đủ 16
npm run verify:all:remote                           # gồm test:vocab:remote + lockdown 2 bảng mới
```
Smoke trên iPhone + Android thật: tạo bộ → bôi đen ở tab Đáp án, `/history/:id`, kết quả + lịch sử dictation → lưu vào
bộ → `/vocab` → ôn 2 thẻ theo bộ → ô trang chủ giảm số; xoá bộ → thẻ về "Chưa phân loại"; GV mở lượt học viên → bôi
đen không có thanh.

**Rollback:** `vercel rollback`; `supabase functions deploy` lại bản trước của 5 function cũ (payload chỉ thêm field
nên giữ bản mới cũng được); `supabase functions delete vocab`. Bảng `vocab_cards`/`vocab_decks` giữ nguyên (vô hại, có
dữ liệu học viên); bỏ hẳn tính năng = migration mới drop bảng — quyết định riêng.

## Next Steps
- Sau 2–4 tuần: đo theo plan.md; tỉ lệ thẻ trống nghĩa cao → mở đợt AI gợi ý nghĩa (D5).
