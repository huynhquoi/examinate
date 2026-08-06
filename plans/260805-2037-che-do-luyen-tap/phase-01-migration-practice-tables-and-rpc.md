# Phase 01 — Migration: `practice_enabled` + 3 bảng + 5 RPC

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** L · **Phụ thuộc:** —

Cờ trên `exams`, ba bảng luyện tập độc lập, và năm hàm plpgsql: đổi tên → token, mở lượt, chấm, và hai hàm đọc cho trang GV.

## Context

- [plan.md](plan.md) · [biên bản brainstorm](../reports/brainstorm-260805-2037-che-do-luyen-tap.md)
- Mẫu để bắt chước: `supabase/migrations/20260805170000_exam_links_and_join.sql` (RPC service_role-only, `for update`, raise ASCII, `security definer` + `search_path = ''`) và `20260731150000_exam_question_stats.sql` (RPC cho `authenticated`, kiểm quyền sở hữu ở dòng đầu, output không có bí mật)
- Luật chấm phải soi khuôn: `20260731160000_audio_per_group.sql:119-266` (bản `grade_attempt` ĐANG CHẠY — "đề này có Listening không" = `question_groups.audio_url is not null`, KHÔNG phải `exam_audio_parts` đã bị drop)
- Quy tắc khớp tên phải khớp: `20260805170000_exam_links_and_join.sql:201-207`
- Bất biến phải sửa: `supabase/tests/schema-invariants.sql:~228` (danh sách bảng deny-all) và `:264-298` (allow-list EXECUTE của `authenticated`)
- Script phải sửa: `scripts/delete-exam.ts` — FK `restrict` mới làm nó cần đếm thêm

## Key Insights

**Vì sao bảng mới chứ không phải cột `mode` trên `exam_attempts`.**
`exam_attempts` cõng clamp + grace 30s + `stall_credit_seconds` + cron auto-grade + trigger `protect_submitted_attempt` (cấm xoá bài đã nộp ở MỌI role). Luyện tập ngược lại hoàn toàn: làm lại vô hạn, mất giữa chừng thì làm phát khác. Một cột `mode` nghĩa là if-else trong timer, trong unique constraint, trong trigger, và trong chỗ quyết định hiện đáp án — bốn nhánh, mỗi nhánh một cơ hội để nhánh luyện tập rò vào nhánh thi thật. Xem thêm quyết định #3 trong biên bản.

**`practice_enabled` ĐỘC LẬP với `is_published` — không phải "và", không phải "hoặc".**
Đây là chỗ trực giác sai. §9 nói sau kỳ thi phải `is_published = false`; quyết định #2 nói GV thường mở luyện tập cho **đề cũ đã hết chu kỳ thi thật**. Nếu `practice-start` cũng đòi `is_published` thì đúng cái ca dùng chính bị chặn. Nên hai cờ gác hai cửa khác nhau, và tổ hợp NGUY HIỂM là cả hai cùng bật — đó là thứ phase 05 cảnh báo, không phải thứ DB chặn (GV có quyền làm nếu thật sự muốn).

**Hai endpoint GHI mới mở cho `anon`, và phanh KHÔNG phải là niềm tin.**
Trước plan này, `join-exam` là function duy nhất `anon` tạo được hàng mới qua, và phanh của nó là `max_uses` + `expires_at` + `revoked_at`. Luyện tập không có link nên không có ba thứ đó. Phanh thay thế nằm trong **hình dạng của index**, không trong code:

- `practice_identity_tokens.student_id` **UNIQUE** + `on conflict do update` → bảng chặn cứng ở cỡ roster (~30 hàng). Gọi `practice-join` một triệu lần vẫn ra một triệu lần cùng một hàng.
- `practice_attempts` partial unique trên **lượt CHƯA NỘP** → một hàng cho mỗi `(em, đề, scope, part)` đang dở. Bấm "Luyện" mười lần liền không sinh mười hàng rác, và bảng lịch sử của GV không đầy hàng trống.

Cả hai đều là phanh *cấu trúc*: không có đường code nào lách được, kể cả từ Studio.

**`on conflict ... where submitted_at is null` là lý do `practice_start_attempt` phải là RPC.**
supabase-js `.upsert()` không diễn đạt được conflict target trên **partial index có expression**. Và đó cũng là chỗ đúng để kiểm `practice_enabled`: kiểm ở Edge Function nghĩa là hai nơi kiểm, và hai nơi sẽ lệch — cùng lý do biên bản link lớp đã ghi cho `join_exam_link`.

Expression đó phải là **`coalesce(part, 0)`**, không phải `part` trần: Postgres coi NULL là khác nhau trong unique index, nên `scope = 'full'` (part NULL) sẽ KHÔNG bao giờ conflict và cái phanh biến mất đúng ở chỗ tốn nhiều thời gian nhất (full test 2 tiếng). `0` an toàn vì CHECK đã cấm `part = 0`.

**`practice_answers.is_correct` là `not null` — và đó là một phát biểu về thiết kế.**
Ở `attempt_answers` cột này nullable vì NULL mã hoá "bị clamp / chưa chấm" (§7). Luyện tập không có clamp, không có cron, không có deadline server — nên NULL ở đây sẽ không mã hoá gì cả, chỉ là một trạng thái không ai giải thích được. `not null` làm việc "không có clamp" hiện ra ngay trong schema.

**Điểm quy đổi CHỈ cho `scope = 'full'`, và DB cưỡng chế.**
Một part lẻ không phải một section: 30/30 Part 5 không có ánh xạ nào trong `score_conversion`. Bịa ra một con số là NEVER #9 dạng tinh vi nhất — điểm sai mà trông như đúng. CHECK `practice_scaled_only_for_full` chặn ở tầng dữ liệu, nên kể cả một hàm viết sai ở phiên sau cũng không ghi được.

**Quy tắc khớp tên phải là MỘT bản, nhưng KHÔNG sửa `join_exam_link`.**
Hai bản của một phép chuẩn hoá quyết định *ai là ai* là loại drift tệ nhất. Nhưng `create or replace` lại `join_exam_link` trong migration này nghĩa là thân hàm 130 dòng tồn tại ở hai file migration — người đọc sau không biết bản nào đang chạy. Nên: tách helper `normalize_student_name`, `practice_identify` dùng nó, `join_exam_link` **không đụng**, và `practice-mode.sql` có một assert đối chứng rằng helper cho ra đúng kết quả của biểu thức inline trên một bộ tên khó (lệch dấu, hoa/thường, khoảng trắng kép). Cùng khuôn `verify:deadline-parity` canh TS ↔ SQL.

**Mọi `raise` là ASCII THUẦN.** PostgREST không serialize non-ASCII trong `raise exception` → trả `text/plain "Something went wrong"` + 500, mất sạch code/message (HANDOFF §2, đã đo). Định dạng `TOKEN: mo ta ASCII`; Edge Function dịch sang tiếng Việt (phase 02).

**Bảng mới KHÔNG tự có grant nào** (`20260731090000_lock_default_privileges.sql`). Nhưng ở đây `authenticated` **CỐ Ý không được grant nào trên ba bảng mới**: trang GV đi qua hai RPC `security definer`, vì thống kê cần `question_no` từ `questions` — bảng deny-all (NEVER #2). Hệ quả đẹp: allow-list 4 bảng ở `schema-invariants.sql:203` **không phải sửa**.

**`student_id` cascade ở luyện tập, restrict ở thi thật — không phải bất cẩn.**
`exam_attempts.student_id` là `restrict` vì xoá em ấy là mất điểm vào sổ. Lịch sử luyện tập của một em đã rời lớp không có giá trị đó, và để `restrict` thì em nào chỉ mới luyện tập cũng thành không xoá được — một cản trở mới không đổi lấy gì. Còn em nào ĐÃ thi thật thì `exam_attempts` vẫn chặn như cũ, nên chỗ cần bảo vệ vẫn được bảo vệ.

## Requirements

### DDL

```sql
alter table exams add column practice_enabled boolean not null default false;

-- Định danh nhẹ: đổi (tên khớp roster) lấy token dùng lại cho MỌI đề.
create table practice_identity_tokens (
  token        uuid primary key default gen_random_uuid(),
  -- UNIQUE = cái phanh. Bảng không lớn hơn roster được. Xem Key Insights.
  student_id   uuid not null unique references students (id) on delete cascade,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table practice_attempts (
  id                 uuid primary key default gen_random_uuid(),
  exam_id            uuid not null references exams (id) on delete restrict,
  student_id         uuid not null references students (id) on delete cascade,
  scope              text not null check (scope in ('full', 'part')),
  part               integer check (part between 1 and 7),
  -- HS tự chọn; null = không giới hạn. KHÔNG cưỡng chế ở server (quyết định #7).
  self_timer_seconds integer check (self_timer_seconds between 60 and 10800),
  started_at         timestamptz not null default now(),
  submitted_at       timestamptz,
  raw_correct        integer,
  raw_total          integer,
  -- CHỈ scope='full'. Xem CHECK dưới.
  scaled_listening   smallint,
  scaled_reading     smallint,
  total_score        smallint,
  created_at         timestamptz not null default now(),

  constraint practice_part_matches_scope check (
    (scope = 'part' and part is not null) or (scope = 'full' and part is null)
  ),
  -- NEVER #9 ở tầng dữ liệu: một part lẻ không có điểm quy đổi.
  constraint practice_scaled_only_for_full check (
    scope = 'full'
    or (scaled_listening is null and scaled_reading is null and total_score is null)
  )
);

-- Phanh thứ hai: MỘT lượt chưa nộp cho mỗi (em, đề, scope, part).
-- `coalesce(part, 0)` vì NULL không conflict — xem Key Insights.
create unique index practice_attempts_open_uniq
  on practice_attempts (student_id, exam_id, scope, coalesce(part, 0))
  where submitted_at is null;

create index practice_attempts_student_idx
  on practice_attempts (student_id, started_at desc);

create table practice_answers (
  attempt_id  uuid not null references practice_attempts (id) on delete cascade,
  question_id uuid not null references questions (id) on delete restrict,
  selected    text    not null check (selected in ('A', 'B', 'C', 'D')),
  is_correct  boolean not null,
  primary key (attempt_id, question_id)
);
```

`comment on` cho cả ba bảng + cột `practice_enabled` (ASCII thuần, cùng khuôn `exam_links`).

### RLS + GRANT

```sql
alter table practice_identity_tokens enable row level security;
alter table practice_attempts        enable row level security;
alter table practice_answers         enable row level security;
-- KHÔNG policy nào → deny-all cho anon VÀ authenticated, cùng posture `questions`.

-- Không TRUNCATE cho role nào (RLS không áp dụng cho TRUNCATE).
grant select, insert, update, delete on practice_identity_tokens to service_role;
grant select, insert, update, delete on practice_attempts        to service_role;
grant select, insert, update, delete on practice_answers         to service_role;
```

| Function | `revoke all from` | `grant execute to` |
|---|---|---|
| `practice_identify(text)` | public, anon, authenticated | service_role |
| `practice_start_attempt(uuid,uuid,text,int,int)` | public, anon, authenticated | service_role |
| `grade_practice_attempt(uuid,jsonb)` | public, anon, authenticated | service_role |
| `practice_history(uuid)` | public, anon | **authenticated** |
| `practice_weak_questions(uuid,uuid)` | public, anon | **authenticated** |

`normalize_student_name(text)` là `immutable` `language sql`, grant execute cho `service_role` **thôi** — nó không trả gì bí mật nhưng cũng không có ai khác cần.

`exams.practice_enabled` KHÔNG cần grant mới: `authenticated` đã có `update on exams` + policy "GV toan quyen tren de cua minh".

### RPC

**`normalize_student_name(p text) returns text`** — `lower(regexp_replace(btrim(p), '\s+', ' ', 'g'))`. `immutable`, `search_path = ''`. **KHÔNG `unaccent`** (quyết định #5 của plan link lớp: "Hoà" khớp "Hoa" là ghép sai người).

**`practice_identify(p_name text) returns jsonb`** → `{ token, studentId, fullName }`

```
1. norm := normalize_student_name(p_name); rỗng → NAME_NOT_IN_ROSTER
2. array_agg(s.id) từ public.students where normalize_student_name(s.full_name) = norm
   -- KHÔNG lọc theo created_by: §1 nói một giáo viên. Trùng tên thì bước 3 chặn.
   rỗng → NAME_NOT_IN_ROSTER · >1 → NAME_AMBIGUOUS
3. insert into practice_identity_tokens (student_id) values (...)
     on conflict (student_id) do update set last_seen_at = now()
     returning token
4. trả kèm `full_name` LẤY TỪ ROSTER (chính tả chuẩn của GV), không phải chuỗi HS gõ
```

`array_agg` chứ KHÔNG `select ... into`: `into` gặp nhiều dòng thì lấy dòng đầu và **không báo lỗi** — ghép sai người là lỗi tệ nhất hệ thống này tạo ra được.

**`practice_start_attempt(p_student_id uuid, p_exam_id uuid, p_scope text, p_part integer, p_self_timer integer) returns uuid`**

```
1. exams: tồn tại và practice_enabled → bằng không: PRACTICE_CLOSED
2. scope='part' → p_part phải 1..7; scope='full' → p_part phải null  → BAD_SCOPE
3. scope='part' → đề phải CÓ câu ở part đó (đề Reading-only, luyện Part 3) → PART_EMPTY
4. insert into practice_attempts (exam_id, student_id, scope, part, self_timer_seconds)
     on conflict (student_id, exam_id, scope, coalesce(part, 0)) where submitted_at is null
     do update set started_at = now(), self_timer_seconds = excluded.self_timer_seconds
     returning id
```

Bước 4 `started_at = now()` khi tái dùng là bắt buộc: giữ mốc cũ thì thời gian đã làm trên trang GV nói dối (một lượt bỏ dở tuần trước hiện thành "làm 6 ngày").

**Tham số là `p_student_id`, KHÔNG phải token.** Edge Function tra token → student (một `select`, service_role). Nhờ vậy suite `.sql` test được hàm mà không phải mint token, và không có hàm nào đọc `practice_identity_tokens` ngoài chính đường Edge Function.

**`grade_practice_attempt(p_attempt_id uuid, p_answers jsonb) returns jsonb`**
→ `{ rawCorrect, rawTotal, scaledListening, scaledReading, totalScore, submittedAt }`

```
1. select * from practice_attempts where id = p_attempt_id for update; không thấy → ATTEMPT_NOT_FOUND
2. submitted_at is not null → TRẢ LUÔN số đã có, KHÔNG chạm practice_answers  (idempotent)
3. tập câu trong scope:
     scope='part' → questions where exam_id = ... and part = v.part
     scope='full' → questions where exam_id = ...
4. insert into practice_answers select ... from jsonb_each_text(p_answers) j
     join questions q on q.id = j.key::uuid
     where q.id in (tập ở bước 3) and j.value in ('A','B','C','D')
     -- is_correct = (j.value = q.correct_answer)
     on conflict (attempt_id, question_id) do update set selected, is_correct
5. raw_total = count(tập bước 3);  raw_correct = count(is_correct)
6. scope='full' → raw_l = đúng ở question_no <= 100, raw_r = > 100
     v_has_listening = exists (question_groups where exam_id = ... and audio_url is not null)
     tra score_conversion; thiếu dòng → raise SCORE_TABLE_MISSING (KHÔNG trả NULL — NEVER #9)
     total_score = case when v_has_listening then scaled_l + scaled_r end
   scope='part' → cả ba cột scaled để NULL
7. update practice_attempts set raw_*, scaled_*, submitted_at = coalesce(submitted_at, now())
```

Bước 4 lọc `q.id in (tập bước 3)` là **hàng rào chống ghi chéo**: client gửi 200 câu trong khi lượt này là Part 5 thì 170 câu kia bị bỏ, nên bước 5 không thể phóng đại `raw_correct`, và phase 02 không có gì để lọc lại.

Bước 6 lấy `v_has_listening` từ `question_groups.audio_url` — **KHÔNG** từ `exam_audio_parts` (bảng đó đã `drop` ở `20260731160000`).

**`practice_history(p_student_id uuid) returns table (attempt_id uuid, exam_id uuid, exam_title text, scope text, part smallint, started_at timestamptz, submitted_at timestamptz, raw_correct integer, raw_total integer, total_score smallint)`**

Dòng đầu: `students.created_by = (select auth.uid())` → bằng không `raise ... errcode = '42501'` (ASCII). Trả cả lượt **chưa nộp** (`submitted_at is null` = bỏ dở) — đó là thông tin thật, không phải rác. `order by started_at desc`.

**`practice_weak_questions(p_student_id uuid, p_exam_id uuid default null) returns table (question_no smallint, part smallint, times_answered integer, times_wrong integer)`**

Cùng gate quyền sở hữu. CHỈ đếm trên lượt đã nộp. `order by times_wrong desc, question_no`.
**Output KHÔNG có `question_text`, KHÔNG có `correct_answer`, KHÔNG có `explanation`** — cùng lý do `exam_question_stats`: số lần sai không nói ra đáp án là gì.

### Mã lỗi (ASCII thuần)

| Token | Khi nào | Phase 02 dịch thành |
|---|---|---|
| `NAME_NOT_IN_ROSTER` | tên không khớp roster | "Tên không có trong danh sách lớp. Gõ đúng như giáo viên đã nhập, có dấu." |
| `NAME_AMBIGUOUS` | ≥2 em cùng tên chuẩn hoá | "Có hai bạn cùng tên. Báo giáo viên." |
| `PRACTICE_CLOSED` | đề không tồn tại / `practice_enabled = false` | "Đề này không mở luyện tập." — **gộp hai lý do** |
| `BAD_SCOPE` / `PART_EMPTY` | scope ↔ part không khớp / part rỗng | "Không luyện được phần này." |
| `ATTEMPT_NOT_FOUND` | id lượt sai | "Không tìm thấy lượt luyện tập." |
| `SCORE_TABLE_MISSING` | thiếu dòng `score_conversion` | "Chưa nạp bảng điểm — báo giáo viên." (cùng câu `submit-attempt` đang dùng) |

## Related Code Files

**Tạo:**
- `supabase/migrations/2026080XXXXXXX_practice_mode.sql`
- `supabase/tests/practice-mode.sql`

**Sửa:**
- `supabase/tests/schema-invariants.sql` — thêm 3 bảng vào danh sách deny-all (`~228`); thêm 2 hàm vào allow-list EXECUTE của `authenticated` (`~277`) + đối chứng (`~296`). **KHÔNG** sửa allow-list 4 bảng ở `:203`
- `scripts/delete-exam.ts` — đếm `practice_attempts`, từ chối khi > 0 (FK `restrict`), in số lượt luyện trong bảng tổng kết
- `package.json` — `test:practice`, `test:practice:remote`; nối vào `verify:all` / `verify:all:remote`

## Implementation Steps

1. DDL: cột `practice_enabled` + 3 bảng + 2 index + 2 CHECK tổ hợp + `comment on`
2. RLS enable (không policy) + GRANT bảng cho `service_role` **thôi**
3. `normalize_student_name` → `practice_identify` → `practice_start_attempt` → `grade_practice_attempt`
4. `practice_history` + `practice_weak_questions` (gate quyền sở hữu ở dòng đầu)
5. REVOKE/GRANT execute theo bảng ở trên
6. Sửa `schema-invariants.sql` (3 chỗ)
7. Sửa `scripts/delete-exam.ts`
8. `supabase/tests/practice-mode.sql` cùng khuôn `join-exam-link.sql` (transaction + rollback), gồm assert đối chứng `normalize_student_name`
9. npm scripts; `npm run db:reset && npm run test:schema && npm run test:join-link && npm run test:practice`

Bước 9 chạy `test:join-link` **có chủ đích**: migration này thêm một hàm dùng cùng quy tắc khớp tên, và đường thi thật phải còn xanh nguyên.

## Todo List

- [ ] `practice_enabled` trên `exams`
- [ ] 3 bảng + `practice_attempts_open_uniq` (có `coalesce(part, 0)`) + `practice_attempts_student_idx`
- [ ] CHECK `practice_part_matches_scope` + `practice_scaled_only_for_full`
- [ ] `practice_answers.is_correct` là `not null`
- [ ] RLS enable, KHÔNG policy; GRANT bảng chỉ `service_role`
- [ ] `normalize_student_name` (immutable, không `unaccent`)
- [ ] `practice_identify` — `array_agg`, `on conflict (student_id)`
- [ ] `practice_start_attempt` — kiểm `practice_enabled`, `on conflict ... where submitted_at is null`, `started_at = now()`
- [ ] `grade_practice_attempt` — idempotent, lọc theo scope ở bước 4, `question_groups.audio_url` cho has-listening
- [ ] `practice_history` + `practice_weak_questions` — gate `students.created_by`, output không có bí mật
- [ ] Mọi `raise` ASCII thuần, dạng `TOKEN: mo ta`
- [ ] `schema-invariants.sql`: deny-all list + EXECUTE allow-list + đối chứng
- [ ] `scripts/delete-exam.ts` đếm và chặn theo `practice_attempts`
- [ ] `supabase/tests/practice-mode.sql` + npm scripts + nối `verify:all`
- [ ] `db:reset` → `test:schema` / `test:join-link` / `test:practice` xanh

## Success Criteria

Trong `supabase/tests/practice-mode.sql`:

- [ ] Tên khớp → có token; gọi LẠI → **cùng token**, bảng vẫn 1 hàng, `last_seen_at` mới hơn
- [ ] Khác hoa/thường + khoảng trắng kép → **cùng token**; lệch dấu → `NAME_NOT_IN_ROSTER`
- [ ] Hai HS cùng tên chuẩn hoá → `NAME_AMBIGUOUS`, KHÔNG ghép bừa
- [ ] `normalize_student_name` khớp ĐÚNG biểu thức inline của `join_exam_link` trên bộ tên khó (assert đối chứng)
- [ ] `practice_enabled = false` → `PRACTICE_CLOSED`; đề không tồn tại → **cùng mã**
- [ ] `is_published = false` + `practice_enabled = true` → **mở lượt được** (hai cờ độc lập)
- [ ] `scope='part'` mà `part` null, và `scope='full'` mà có `part` → `BAD_SCOPE`
- [ ] Gọi `practice_start_attempt` 3 lần liền cùng tham số → **1 hàng**, `started_at` mới nhất
- [ ] Nộp lượt đó rồi gọi lại → **hàng MỚI** (làm lại vô hạn), hàng cũ nguyên vẹn
- [ ] `scope='full'`: gọi 2 lần → 1 hàng (partial unique áp cả khi `part` NULL)
- [ ] Chấm Part 5 nhưng gửi kèm đáp án Part 6 → `raw_total = 30`, câu Part 6 **không** vào `practice_answers`
- [ ] Chấm 2 lần cùng payload → cùng số, `submitted_at` KHÔNG đổi; payload KHÁC → số cũng **không đổi**
- [ ] `scope='part'` → `scaled_*` và `total_score` đều NULL
- [ ] `scope='full'` đề đủ audio → `total_score` = tổng hai section, tra bảng (KHÔNG × 5)
- [ ] `scope='full'` đề Reading-only → `total_score` NULL, `scaled_reading` có giá trị
- [ ] `insert practice_attempts` với `scope='part'` + `total_score = 300` → `23514`
- [ ] Hai hàm cho GV: gọi bằng GV KHÁC → `42501`; output không cột nào chứa `correct_answer` / `question_text`
- [ ] `delete from students` khi em đó chỉ có lượt LUYỆN → **xoá được** (cascade)
- [ ] `delete from exams` khi đề đã có lượt luyện → `23503`
- [ ] `npm run test:schema` xanh · `npm run test:join-link` xanh (không hồi quy)

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Bơm hàng qua endpoint mở cho `anon` | `unique (student_id)` + partial unique trên lượt chưa nộp — phanh cấu trúc, có test |
| `coalesce(part, 0)` bị quên → full test không có phanh | Có test riêng cho `scope='full'` gọi 2 lần |
| Ghi chéo part → `raw_correct` phóng đại | Lọc `q.id in (tập scope)` **trong** RPC, có test |
| Quy tắc khớp tên trôi khỏi `join_exam_link` | Assert đối chứng + chạy lại `test:join-link` ở bước 9 |
| Bịa `scaled` cho part lẻ | CHECK ở DB, có test `23514` |
| Dùng `exam_audio_parts` đã bị drop | Đã ghi rõ ở Context + Key Insights; `db:reset` sẽ vỡ ngay nếu sai |
| Quên GRANT → chết im lặng | Fail-closed; `test:schema` + bước 9 chạy thật |
| Non-ASCII trong `raise` → mất message | Chỉ ASCII; tiếng Việt ở phase 02 |
| Migration trên DB đang có dữ liệu | Chỉ THÊM: một cột có DEFAULT, ba bảng mới. Không đụng bảng cũ |

## Security Considerations

- Ba bảng mới **deny-all** cho `anon` và `authenticated` — cùng posture `questions`. Trang GV đi qua RPC `security definer` có gate quyền sở hữu, không qua PostgREST.
- `grade_practice_attempt` đọc `questions.correct_answer` nhưng **chỉ trả về con số đếm**. Đáp án đi ra client ở phase 02, qua `fetchExamForReview`, sau khi `submitted_at` đã được đóng dấu.
- `practice_identify` KHÔNG trả gì ngoài token + id + tên của chính em ấy. Không liệt kê roster, không xác nhận tên nào khác tồn tại.
- `PRACTICE_CLOSED` gộp "đề không tồn tại" với "chưa bật luyện tập": không cho người dò `exam_id` biết mình dò đúng hướng.
- Hai hàm cho `authenticated` gate `students.created_by = auth.uid()` ở **dòng đầu**. `auth.uid()` là NULL khi gọi bằng `service_role`, nên Edge Function cũng không lách qua — đúng chủ đích, hai hàm đó là của trang GV.

## Next Steps

Phase 02 (4 Edge Function) gọi ba RPC `service_role`. Phase 05 (trang GV) chỉ cần cột `practice_enabled` + hai RPC `authenticated` — chạy song song được.
