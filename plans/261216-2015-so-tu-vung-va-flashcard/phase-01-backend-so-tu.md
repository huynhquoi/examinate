# Phase 01 — Backend sổ từ

## Context Links
- [plan.md](plan.md) (trục chung) · [brainstorm](../reports/brainstorm-261216-1958-so-tu-vung-va-flashcard.md) §Thiết kế ·
  [research](../reports/researcher-261216-1958-ts-fsrs-va-boi-den-mobile.md) §3 (cột Postgres)
- Khuôn mẫu: `supabase/functions/dictation-history/` (index + 1 file/action), `_shared/practice-identity.ts`,
  `_shared/http.ts` (`json`, `UUID_RE`, `handlePreflight`), `_shared/dictation-review-payload.ts` (Deno import
  `src/lib/**`), `supabase/migrations/20261208090000_practice_join_throttle.sql` (style SQL mới: comment Anh 1 dòng),
  `20260927090000_dictation_attempts.sql` (snapshot + grants), `supabase/tests/dictation-attempts.sql` (khung test)

## Overview
- Priority: P2. Status: completed (2026-12-17). Effort: 7h. Phụ thuộc: —.
- Bảng `vocab_decks` + `vocab_cards` + trigger trần (1000 thẻ, 50 bộ / em) + RPC đếm theo bộ + Edge Function `vocab`
  (8 action: thẻ `list`/`create`/`update`/`delete`, bộ `deck-list`/`deck-create`/`deck-rename`/`deck-delete`) + test SQL +
  verify function + nối guard + docs deploy. Chưa dùng `ts-fsrs`.

## Key Insights
- Cột FSRS có default = thẻ MỚI → phase này không cần `ts-fsrs`. Bước 0 probe `newCard()` khoá default thật.
- **KHÔNG đặt CHECK "practice/dictation phải có exam_id"**: FK `ON DELETE SET NULL` chạy UPDATE → CHECK đó nổ →
  `delete-exam` hỏng. Chỉ CHECK `manual ⇒ mọi id NULL`. "Phải có nguồn" kiểm ở function lúc `create`.
- **Bộ cùng chủ với thẻ — FK kép:** `vocab_decks` có `unique (id, student_id)`; `vocab_cards` có `foreign key (deck_id,
  student_id) references vocab_decks (id, student_id) on delete set null (deck_id)`. MATCH SIMPLE → `deck_id` null không
  bị kiểm. Bộ của em B gắn vào thẻ em A = 23503 ở DB, mọi đường ghi (kể cả Studio). **Danh sách cột `(deck_id)` là bắt
  buộc**: `set null` thường sẽ null luôn `student_id` (NOT NULL) → xoá bộ nổ. Cú pháp này cần PG ≥ 15 (local
  `supabase/config.toml` `major_version = 17`).
- Xoá bộ chỉ null `deck_id` → cột FSRS của thẻ không bị đụng (test SQL + verify chứng minh).
- **Trần race-safe, một hàm trigger dùng chung** `vocab_enforce_student_cap()` (tham số `TG_ARGV`: trần + mã lỗi): khoá
  hàng `students` của em (`for no key update` — không xung đột `FOR KEY SHARE` của FK check từ bảng khác) rồi đếm bằng
  `execute format('… from public.%I …', tg_table_name)`. Thẻ (1000) và bộ (50) cùng khoá một hàng → tuần tự hoá theo
  em. Cùng khuôn "khoá hàng cha" của `join_exam_link`; trigger áp mọi role như `protect_submitted_attempt`.
- `raise` ASCII thuần `VOCAB_CAP_REACHED: …` / `VOCAB_DECK_CAP_REACHED: …` — PostgREST nuốt non-ASCII thành 500.
- Trùng: unique `(student_id, lower(btrim(word)))` trên MỌI bộ (một lịch FSRS mỗi từ) → 409 `duplicate_word` + `cardId`
  (thẻ cũ có thể nằm bộ khác — UI dẫn tới đó); unique `(student_id, lower(btrim(name)))` cho bộ → 409 `duplicate_deck`.
- Đếm theo bộ bằng RPC `vocab_deck_summary(p_student_id)` (`group by deck_id`, một lệnh) — không N truy vấn, không kéo
  hàng về đếm ở JS (trần thẻ 1000 = đúng row cap PostgREST, dễ vỡ). Chỉ `service_role` được EXECUTE.
- Ownership `update`/`delete`/`deck-rename`/`deck-delete` trong MỘT lệnh `.eq('id').eq('student_id', me).select()` → 0
  hàng = 403 gộp. `deckId`/`deck` trong body: function kiểm chủ trước (403 gộp, trả `name` dùng lại ở phase 03); FK kép là
  bảo đảm cuối — 23503 trên `vocab_cards_deck_fk` (bộ bị xoá giữa chừng) cũng → 403.
- DEFAULT PRIVILEGES đã thu hồi quyền mặc định → migration PHẢI `grant … to service_role`; hàm trigger + RPC `revoke all …
  from public, anon, authenticated`.
- PostgREST row cap 1000 → `list` phân trang 50/trang. Function mới phải chạy `npx supabase functions serve`.

## Requirements
**Schema** (một file migration):

```sql
create table public.vocab_decks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  constraint vocab_decks_id_student_key unique (id, student_id)
);
create unique index vocab_decks_student_name_key on public.vocab_decks (student_id, lower(btrim(name)));

create table public.vocab_cards (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  deck_id uuid,                                        -- null = "Chưa phân loại"
  word text not null check (char_length(btrim(word)) between 1 and 60),
  meaning text check (meaning is null or char_length(meaning) between 1 and 300),
  context_sentence text check (context_sentence is null or char_length(context_sentence) between 1 and 300),
  source_kind text not null check (source_kind in ('practice', 'dictation', 'manual')),
  exam_id uuid references public.exams (id) on delete set null,
  group_id uuid references public.question_groups (id) on delete set null,
  question_id uuid references public.questions (id) on delete set null,
  due_at timestamptz not null default now(),
  stability double precision not null default 0,      -- defaults locked by step 0 probe
  difficulty double precision not null default 0,
  state smallint not null default 0 check (state between 0 and 3),
  schedule_status text not null default 'new',         -- no CHECK: value set owned by ts-fsrs
  last_review_at timestamptz,
  reps integer not null default 0 check (reps >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  scheduled_days integer not null default 0 check (scheduled_days >= 0),
  learning_step smallint not null default 0 check (learning_step >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vocab_cards_deck_fk foreign key (deck_id, student_id)
    references public.vocab_decks (id, student_id) on delete set null (deck_id),
  constraint vocab_cards_manual_has_no_source check (
    source_kind <> 'manual' or (exam_id is null and group_id is null and question_id is null))
);
create unique index vocab_cards_student_word_key on public.vocab_cards (student_id, lower(btrim(word)));
create index vocab_cards_student_due_idx on public.vocab_cards (student_id, due_at);
create index vocab_cards_student_deck_idx on public.vocab_cards (student_id, deck_id);  -- deck filter + FK set null
-- vocab_enforce_student_cap() + 2 trigger: cards ('1000','VOCAB_CAP_REACHED'), decks ('50','VOCAB_DECK_CAP_REACHED')
-- vocab_deck_summary(p_student_id uuid) returns table (deck_id uuid, card_count int, due_count int), language sql stable
-- RLS enable cả 2 bảng (không policy), grant select/insert/update/delete to service_role, revoke hàm khỏi public/anon/authenticated
```

**Hợp đồng `vocab`** (POST JSON `{ identityToken, action, … }`; token sai → 403 `invalid_identity`; action lạ → 400).
`deck` (lọc) = UUID bộ | `'uncategorized'` | vắng (= tất cả). `deckId` (gán) = UUID | `null` (= chưa phân loại).

| action | input | 200 | lỗi riêng |
|---|---|---|---|
| `list` | `deck?`, `q?` (≤60, `ilike` trên `word`, escape `%_\`), `page?` | `{ cards, page, pageSize: 50, total }` | 400; 403 bộ em khác |
| `create` | `word`, `meaning?`, `contextSentence?`, `deckId?`, `sourceKind`, `examId?`, `groupId?`, `questionId?` | `{ card }` | 400; 403; 409 `duplicate_word {cardId}`; 409 `card_cap_reached` |
| `update` | `cardId` + ≥1 trong `word`/`meaning`/`contextSentence`/`deckId` (`null` xoá meaning/context, đưa về chưa phân loại) | `{ card }` | 400; 403; 409 `duplicate_word` |
| `delete` | `cardId` | `{ ok: true }` | 403 |
| `deck-list` | — | `{ decks: [{ id, name, cardCount, dueCount, createdAt }], uncategorized: { cardCount, dueCount }, total: { cardCount, dueCount } }` | — |
| `deck-create` | `name` | `{ deck }` | 400; 409 `duplicate_deck`; 409 `deck_cap_reached` |
| `deck-rename` | `deckId`, `name` | `{ deck }` | 400; 403; 409 `duplicate_deck` |
| `deck-delete` | `deckId` | `{ ok: true, movedCards }` | 403 |

`card = { id, word, meaning, contextSentence, deckId, sourceKind, examId, examTitle, examHidden, groupId, questionId,
dueAt, state, reps, createdAt }` (`examTitle` null khi đề đã xoá, `examHidden` = `exams.is_disabled`). `decks` sắp theo
`name`; thẻ theo `created_at desc`. Message lỗi tiếng Việt, vd trần thẻ: "Sổ từ đã đủ 1000 thẻ. Xoá bớt thẻ cũ để
thêm."; trần bộ: "Đã có 50 bộ từ. Xoá bớt bộ cũ để tạo bộ mới."

**Chuẩn hoá** (`src/lib/vocab/vocab-text.ts`, dùng chung client + Deno): `normalizeVocabWord` = NFC, trim, gộp khoảng
trắng, bỏ dấu câu/ngoặc/nháy (cả nháy cong) bao ngoài → 1–60 ký tự. `normalizeDeckName` = NFC, trim, gộp khoảng trắng
→ 1–40. `meaning`: trim, `''`→null, ≤300. `contextSentence`: gộp khoảng trắng, `''`→null, ≤300 (dài hơn → 400).

**Nguồn:** `manual` ⇒ mọi id vắng/null (có → 400). `practice` ⇒ `examId` + `groupId` bắt buộc, `questionId` tuỳ.
`dictation` ⇒ `examId` + `groupId` bắt buộc, `questionId` null. Id phải UUID; FK đề/đoạn/câu không tồn tại → 400. Không
kiểm group thuộc đúng đề (phải đọc `question_groups`) — lệch chỉ hỏng link của chính em đó.

**Phi chức năng:** mỗi file < 200 dòng; log lỗi chỉ mã PG (không log nội dung thẻ — câu ngữ cảnh là nội dung sách).

## Architecture
```
client ─POST {identityToken, action, …}─▶ vocab/index.ts ── handlePreflight, parse JSON
   resolveIdentity(token) ──✗──▶ 403 rejectIdentity()
        │✓ studentId (never from body)
        ▼
   card actions: list │ create │ update │ delete        deck actions: deck-list │ deck-create │ deck-rename │ deck-delete
        │  vocab-input.ts (validate/normalize)  vocab-deck-access.ts (ownsDeck / resolveDeckFilter → 403)
        │  vocab-card-row.ts (COLUMNS, row→dto, PG error→Response)
        ▼
   vocab_decks ◀──FK (deck_id, student_id) on delete set null (deck_id)── vocab_cards
        ▲ trigger vocab_enforce_student_cap('50', …)            ▲ trigger vocab_enforce_student_cap('1000', …)
        └─ rpc vocab_deck_summary(me) ── group by deck_id ──▶ deck-list
   embed exams(title, is_disabled)          [NEVER from('questions' | 'question_groups')]
```

## Related Code Files
**Tạo**
- `supabase/migrations/20261216090000_vocab_cards.sql` — 2 bảng, FK kép, index, hàm trigger trần + 2 trigger, RPC, RLS, grants
- `supabase/tests/vocab-cards.sql` — constraint, FK kép, trigger trần, RPC, quyền
- `supabase/functions/vocab/index.ts` — router + gate (`ACTIONS` mở rộng ở phase 03)
- `supabase/functions/vocab/vocab-input.ts` — validate/normalize body
- `supabase/functions/vocab/vocab-card-row.ts` — `COLUMNS`, row→dto, map 23505/23503/`VOCAB_*_CAP_REACHED`
- `supabase/functions/vocab/vocab-deck-access.ts` — kiểm chủ bộ, dịch `deck` thành điều kiện lọc
- `supabase/functions/vocab/{list,create,update,delete}-action.ts`
- `supabase/functions/vocab/deck-{list,create,rename,delete}-action.ts`
- `src/lib/vocab/vocab-text.ts` — `normalizeVocabWord`, `normalizeDeckName`, `VOCAB_LIMITS`
- `scripts/lib/vocab-fixtures.ts` — học sinh placeholder, join lấy token, `callVocab`, dọn (dùng lại ở phase 03)
- `scripts/verify-vocab-fn.ts` — verify thẻ + gate (tách `scripts/verify-vocab-deck-fn.ts` cho bộ nếu file > 200 dòng)
- `scripts/verify-vocab-text.ts` — verify offline chuẩn hoá (phase 02/03 mở rộng)

**Sửa**
- `package.json` — `test:vocab`, `test:vocab:remote`, `verify:vocab-fn` (+ `verify:vocab-deck-fn` nếu tách),
  `verify:vocab-text`; nối vào `verify:all`; `verify:vocab-text` vào `verify:offline` (CI); `test:vocab:remote` vào
  `verify:all:remote`
- `supabase/tests/schema-invariants.sql` — `vocab_cards`, `vocab_decks` vào danh sách deny-all (nhãn "8 bảng" → "10 bảng")
- `scripts/verify-client-key-lockdown.ts` — 2 bảng vào `DENIED` (anon SELECT → 42501; chạy cả remote)
- `scripts/verify-rls.ts` — 2 bảng vào `DENIED_TABLES` + seed 1 bộ + 1 thẻ trong bộ cho học sinh fixture (cascade dọn)
- `docs/deployment.md` — danh sách function 15 → 16, mục "Sổ từ" (`db push` TRƯỚC deploy `vocab`)
- `README.md` — "15 functions" → 16 (sơ đồ mermaid + cây thư mục)

## Implementation Steps
0. Probe default ở scratch dir (KHÔNG trong repo — `deno` sinh `deno.lock`):
   `deno eval 'import { DefaultScheduler } from "npm:ts-fsrs@6.0.1"; const s = await DefaultScheduler({ version: "FSRS-6" }); console.log(s.newCard({ cardId: "x", now: new Date() }))'`.
   Ghi vào mục "Kết quả"; sửa default trong migration nếu lệch.
1. Migration theo sketch. Hàm trigger `language plpgsql set search_path = ''`: `perform 1 from public.students where id =
   new.student_id for no key update;` rồi `execute format('select count(*) from public.%I where student_id = $1',
   tg_table_name) into v_count using new.student_id;` `≥ tg_argv[0]::int` → `raise exception '%: student has reached %
   rows', tg_argv[1], tg_argv[0] using errcode = 'P0001'`. Comment Anh 1 dòng ở FK kép (vì sao có column list) và ở khoá
   hàng `students`.
2. Áp local KHÔNG reset: `npx supabase migration up`. CLI đòi reset/lỗi lạ → DỪNG, hỏi user.
3. `supabase/tests/vocab-cards.sql` theo khung `dictation-attempts.sql` (UUID cố định, tên `[VOCAB-TEST] …`). Case:
   - quyền: anon/authenticated 0 quyền trên 2 bảng; service_role đủ 4; RLS bật, 0 policy; anon/authenticated không
     EXECUTE hàm trigger lẫn `vocab_deck_summary`
   - default thẻ mới = kết quả probe; `deck_id` null
   - từ trùng ` Allocate `/`allocate` cùng em (khác bộ vẫn trùng) → 23505; em khác → OK
   - bộ trùng ` Văn phòng `/`văn phòng` cùng em → 23505; em khác → OK; tên rỗng/41 ký tự → 23514
   - 23514 thẻ: word rỗng/61, meaning/context 301, state 4, source_kind lạ, manual + exam_id
   - **bộ khác chủ:** thẻ em A với `deck_id` = bộ em B → 23503 (insert lẫn update)
   - **xoá bộ:** đặt `reps`/`stability`/`due_at` khác default cho thẻ trong bộ → xoá bộ → `deck_id` null, `student_id` và
     cột FSRS y nguyên
   - FK nguồn: xoá question → `question_id` null; xoá exam (không attempt) → 3 id null, thẻ còn; xoá student → thẻ + bộ mất
   - trần thẻ: `disable trigger`, chèn 999 (`generate_series`), `enable trigger`; thẻ 1000 OK; thẻ 1001 → P0001, message
     bắt đầu `VOCAB_CAP_REACHED`; em khác vẫn chèn được
   - trần bộ: tương tự 49 → bộ 50 OK, bộ 51 → `VOCAB_DECK_CAP_REACHED`
   - `vocab_deck_summary`: đúng `card_count`/`due_count` cho từng bộ + hàng `deck_id` null
4. `src/lib/vocab/vocab-text.ts` + `scripts/verify-vocab-text.ts`: `"  Allocate."`→`Allocate`, `“budget”`→`budget`,
   `take   into account`→`take into account`, chuỗi chỉ dấu câu → rỗng, 61 ký tự; tên bộ gộp khoảng trắng, 41 ký tự.
5. Function theo khuôn `dictation-history/index.ts`. `create` map lỗi insert: 23505 → select id thẻ cũ → 409; 23503 trên
   `vocab_cards_deck_fk` → 403, khác → 400; `VOCAB_CAP_REACHED` → 409 `card_cap_reached`. `deck-delete` đếm thẻ trong bộ
   (head count) trước khi xoá để trả `movedCards`. `update` set `updated_at`.
6. `scripts/lib/vocab-fixtures.ts` + verify (dùng `exam-fixtures.ts`). Case:
   - gate: thiếu token / UUID ngẫu nhiên → 403; action lạ / body không JSON → 400
   - create manual → default thẻ mới, `deckId` null; trùng `  ALLOCATE.` → 409 + `cardId` thẻ cũ
   - 400: word rỗng/61, sourceKind lạ, manual + examId, practice thiếu groupId, id không phải UUID, context 301, FK nguồn
     UUID không tồn tại
   - create practice với id đề fixture (`buildExam` trả `examId` + `byNo` → admin đọc `group_id` của câu) → `examTitle`
     đúng; admin đặt `is_disabled = true` → `list` vẫn trả thẻ, `examHidden` true
   - NEVER #7: body kèm `studentId` em B, token em A → thẻ thuộc A
   - list: chỉ thẻ của mình; `q` không phân biệt hoa thường; `q='_'` không khớp mọi từ; trang 2; `total`
   - update: nghĩa → 200, `meaning: null` xoá; đổi word trùng → 409; thẻ em B → 403, thẻ B không đổi
   - delete: thẻ em B → 403; của mình → ok; xoá lại → 403
   - **bộ:** `deck-create` → 200; tên trùng khác hoa thường → 409 `duplicate_deck`; tên rỗng/41 → 400; `deck-rename`
     của mình → 200, trùng → 409, bộ em B → 403
   - **bộ khác chủ:** `create`/`update` với `deckId` bộ em B → 403; `list` `deck` = bộ em B → 403; `deck` không phải
     UUID/`'uncategorized'` → 400
   - **chuyển bộ:** `update {deckId: bộ A2}` → 200; `{deckId: null}` → chưa phân loại; `list deck=<A2>` / `'uncategorized'`
     trả đúng tập thẻ
   - **xoá bộ:** admin đặt `reps`/`stability` khác default cho thẻ trong bộ → `deck-delete` → `movedCards` đúng; thẻ còn,
     `deckId` null, cột FSRS y nguyên; `deck-delete` bộ em B → 403, bộ B còn
   - `deck-list`: `cardCount`/`dueCount` mỗi bộ + `uncategorized` + `total` khớp số admin đếm
   - race trần thẻ: admin chèn 998 thẻ cho em C; 5 `create` song song → đúng 2 × 200 + 3 × 409 `card_cap_reached`, đếm 1000
   - race trần bộ: admin chèn 48 bộ cho em C; 5 `deck-create` song song → 2 × 200 + 3 × 409 `deck_cap_reached`, đếm 50
   - tĩnh: mọi file `supabase/functions/vocab/*.ts` không chứa `from('questions'` / `from('question_groups'`
7. Nối guard: schema-invariants, lockdown, verify-rls, `package.json`.
8. `deno check supabase/functions/vocab/index.ts` + `deno lint supabase/functions/vocab`; `npx supabase functions serve`;
   chạy các lệnh ở Success Criteria.
9. Docs: `docs/deployment.md` (16 function + mục "Sổ từ (`20261216090000_vocab_cards.sql`)": `db push` TRƯỚC deploy
   `vocab`, function fail-closed 500 nếu chưa có bảng; remote cần PG ≥ 15), README đếm function.
10. Commit (vd `feat: bảng sổ từ, bộ từ và edge function vocab`, `test: verify sổ từ`), KHÔNG trailer `Co-Authored-By`.

## Todo List
- [x] Probe `newCard()` → khoá default
- [x] Migration (2 bảng, FK kép, trigger trần, RPC) + `npx supabase migration up`
- [x] `supabase/tests/vocab-cards.sql` + npm scripts
- [x] `src/lib/vocab/vocab-text.ts` + `verify-vocab-text.ts`
- [x] Function `vocab`: 4 action thẻ + 4 action bộ + input/row/deck-access
- [x] Verify function + fixtures (gồm 2 race trần)
- [x] schema-invariants / lockdown / verify-rls / `verify:all*` / `verify:offline`
- [x] docs/deployment.md + README

## Success Criteria
- `npm run test:vocab` và `npm run test:schema` xanh (10 bảng deny-all).
- `npm run verify:vocab-text` xanh; `npm run verify:vocab-fn` (+ `verify:vocab-deck-fn` nếu tách) xanh khi
  `npx supabase functions serve` đang chạy.
- `npm run verify:rls` + `npm run verify:lockdown` xanh với 2 bảng mới.
- `deno check supabase/functions/vocab/index.ts` sạch; `npm run typecheck && npm run lint` sạch.
- `grep -rnE "from\('(questions|question_groups)'" supabase/functions/vocab` → 0.
- `npm run verify:all` xanh.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| Default FSRS lệch `newCard()` → thẻ đầu chấm sai | TB / TB | Bước 0 probe; phase 03 verify thẻ mới "Được" ra đúng bước học |
| CHECK chặn `ON DELETE SET NULL` → `delete-exam` hỏng | TB / Cao | Không đặt CHECK đó; test SQL xoá đề có thẻ trỏ tới |
| Quên column list `(deck_id)` → xoá bộ null `student_id` → nổ | TB / Cao | Sketch ghi sẵn; test SQL + verify xoá bộ |
| Remote Postgres < 15 → migration lỗi cú pháp | Thấp / TB | Runbook kiểm `select version()` trước `db push`; migration transactional nên lỗi = không áp gì |
| Trigger khoá hàng `students` làm GV sửa tên chờ | Thấp / Thấp | `for no key update`, transaction 1 lệnh insert |
| `migration up` local đòi reset | Thấp / TB | Dừng, hỏi user; không tự `db:reset` |
| Function import `src/lib` → `BOOT_ERROR` local sau `git checkout` (đã ghi ở deployment.md) | TB / Thấp | Restart `functions serve` |

## Security Considerations
- NEVER #7: `studentId` chỉ từ token; verify chứng minh `studentId` trong body bị bỏ qua.
- Bộ của em khác: 403 gộp ở function VÀ FK kép ở DB — không đường ghi nào gắn được thẻ vào bộ người khác.
- 403 gộp cho thẻ/bộ em khác hoặc không tồn tại; KHÔNG xoá token.
- RLS deny-all 2 bảng, không grant anon/authenticated; RPC chỉ `service_role`; `verify:lockdown:remote` kiểm 42501.
- NEVER #2 không mở thêm bề mặt: function không đọc `questions`/`question_groups` (grep + verify tĩnh).
- Câu ngữ cảnh ≤ 300 ký tự (~1 câu, §12), chỉ chủ thẻ đọc; không log nội dung. Trần 1000 thẻ / 50 bộ mỗi em là phanh.

## Rollback
- Trước khi push remote: xoá file migration; local chạy `drop table public.vocab_cards, public.vocab_decks; drop function
  public.vocab_enforce_student_cap(), public.vocab_deck_summary(uuid);` (không reset).
- Sau khi push: migration MỚI drop 2 bảng + 2 hàm (không sửa migration đã push); `supabase functions delete vocab`.
  Không bảng/function nào khác phụ thuộc → không lan.

## Next Steps
- Phase 02 dùng 8 action (thẻ + bộ). Phase 03 thêm `due`/`review` (nhận `deck?`) vào cùng function.

## Kết quả
- Probe `newCard()` (ts-fsrs@6.0.1, Deno 2.9.7, 2026-12-17): `stability 0, difficulty 0, state 0, scheduleStatus 'new',
  lastReviewAt null, reps 0, lapses 0, scheduledDays 0, learningStep 0` → khớp default migration, không sửa.
  `preview()` trả object chỉ có `.map`; thẻ mới: Quên +60s, Khó +330s, Được +600s (bước học 1), Dễ +8 ngày (state 2).
- Lệch so với plan (có chủ đích): `supabase/config.toml` thêm `[functions.vocab] verify_jwt = false` (thiếu trong plan —
  không có thì gateway trả 401); 3 action ghi bộ gộp một file `deck-write-actions.ts` (chung map lỗi + dto); thêm 3
  index partial trên `exam_id`/`group_id`/`question_id` để `delete-exam` không seq-scan thẻ mỗi hàng bị xoá; verify bộ
  tách `verify-vocab-deck-fn.ts`.
- Review (SEALED 9/10): sửa H1 — tra thẻ trùng với từ có `*` (PostgREST đổi `*` thành `%`) giờ lọc ứng viên bằng `ilike`
  rồi so khớp chính xác; `escapeLike` đổi `*` → `_`. User chấp nhận 2 đánh đổi (2026-12-17): (M1) đoán trúng UUID một đề
  đã ẩn thì thẻ hiện TÊN đề đó (không lộ nội dung; plan vốn hiện tên đề ẩn kèm "(đề đã ẩn)"); (M2) `movedCards` của
  `deck-delete` đếm trước khi xoá nên có thể lệch khi đồng thời chuyển thẻ (chỉ hiển thị).
