# Phase 01 — Migration: `exam_links` + RPC `join_exam_link`

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** L · **Phụ thuộc:** —

Bảng link lớp, cột `link_id` trên `exam_attempts`, và một hàm plpgsql đổi (slug, tên) → token attempt trong MỘT transaction.

## Context

- [plan.md](plan.md) · [biên bản brainstorm](../reports/brainstorm-260805-1422-class-join-links.md)
- Mẫu để bắt chước: `supabase/migrations/20260805090000_edit_exam_group_function.sql` (RPC service_role-only, raise ASCII, trả jsonb) và `20260731110000_add_stall_credit_function.sql` (hàm ngắn, `security definer` + `search_path = ''` + grant execute)
- RLS phải soi khuôn: `20260728120100_rls_policies.sql:58-73` (policy `exam_attempts` — thừa hưởng quyền từ đề)
- Bất biến phải sửa: `supabase/tests/schema-invariants.sql:203` (allow-list `authenticated` 3 bảng)
- Trigger phải biết là có: `20260731120000_protect_submitted_attempt.sql`

## Key Insights

**Vì sao RPC, không phải 3 lần gọi từ Edge Function.**
supabase-js không mở được transaction. `uses++` và `insert attempt` rời nhau: 30 em bấm cùng lúc 14:00 thì cả 30 đọc `uses = 0` rồi cùng ghi → vượt cap. `for update` trên hàng link trong một transaction là cách duy nhất đúng. Cùng lý do đã dùng ở `import_exam` và `edit_exam_group`.

**Vì sao `unique (link_id, student_id)` chứ không phải `(exam_id, student_id)`.**
`protect_submitted_attempt` chặn xoá bài đã nộp ở **mọi role, kể cả `service_role`**. Khoá theo đề → em nào nộp rồi là vĩnh viễn không thi lại được, GV không có đường cứu. Khoá theo link → cho thi lại = tạo link mới. Đây là lý do duy nhất khiến việc bỏ đường "sinh link từng em" không mất năng lực nào.

**Vì sao kiểm `LINK_FULL` SAU khi kiểm resume, không phải trước.**
Em đã join rồi thì đã tiêu một `use`. Kiểm cap trước thì lớp đủ 30/30, một em reload mất localStorage → bị chặn khỏi chính bài mình đang làm. Thứ tự các bước trong hàm là một phần của tính đúng, không phải chuyện sắp xếp cho gọn.

**Vì sao dòng "resume attempt sống của cùng ĐỀ, bất kể link".**
GV nghi link lộ → rút link, phát link mới. Nếu chỉ tìm attempt dưới link mới thì cả lớp nhận attempt trắng và mất sạch bài đang làm. Tìm theo đề trước, theo link sau.

**Tên trùng phải LỖI, không được đoán.**
`select ... into` trong plpgsql gặp nhiều dòng thì lấy dòng đầu và **không báo lỗi**. Hai em cùng tên "Nguyễn Văn A" trong một lớp là chuyện thật; ghép sai người là lỗi tệ nhất hệ thống này có thể tạo ra — em A làm bài, điểm vào sổ của em B, không ai phát hiện. Dùng `array_agg` rồi đếm, không dùng `select into`.

**Bảng mới KHÔNG tự có grant nào** (`20260731090000_lock_default_privileges.sql`). Quên `grant` → Edge Function và trang GV chết. Fail-closed nên sẽ ồn ào, nhưng ồn ào lúc 14:00 ngày thi thì vẫn là mất buổi thi.

**Mọi `raise` là ASCII THUẦN.** PostgREST không serialize non-ASCII trong `raise exception` → trả `text/plain "Something went wrong"` + 500, mất sạch code/message/hint (HANDOFF §2, đã đo). Định dạng `TOKEN: mo ta ASCII`; Edge Function tách ở dấu `:` đầu rồi dịch sang tiếng Việt.

**KHÔNG tạo index cho phép khớp tên.** Roster ~30 hàng. Seq scan là miễn phí, còn một expression index trên `lower(regexp_replace(...))` là một thứ nữa phải giữ đồng bộ với hàm. Nếu roster lên hàng nghìn thì thêm sau.

## Requirements

### DDL

```sql
create table exam_links (
  id          uuid primary key default gen_random_uuid(),
  exam_id     uuid not null references exams (id) on delete restrict,
  slug        uuid not null unique default gen_random_uuid(),
  label       text,                    -- "Lớp A1 — buổi chiều"; nullable
  class_label text,                    -- set thì chỉ HS lớp đó join được
  expires_at  timestamptz not null,    -- CHỈ gác việc VÀO
  max_uses    integer not null check (max_uses between 1 and 200),
  uses        integer not null default 0 check (uses >= 0),
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  constraint uses_within_cap check (uses <= max_uses)
);

create index exam_links_exam_idx on exam_links (exam_id, created_at desc);

alter table exam_attempts
  add column link_id      uuid references exam_links (id) on delete restrict,
  add column rejoin_count integer not null default 0 check (rejoin_count >= 0);

-- Một em MỘT attempt trên MỘT link. Partial: attempt cũ (link_id null) vẫn hợp lệ.
create unique index exam_attempts_link_student_uniq
  on exam_attempts (link_id, student_id) where link_id is not null;
```

**Không có `created_by`** — quyền thừa hưởng từ đề, đúng khuôn `exam_attempts`. Chủ roster suy ra từ `exams.created_by`. Ít một cột state là ít một đường lệch.

`on delete restrict` trên `link_id`: xoá link không được kéo bài thi theo. Rút link = `revoked_at`, không phải `delete`. Xoá cứng chỉ đi được khi link chưa sinh attempt nào — FK tự cưỡng chế, client chỉ cần dịch lỗi `23503`.

### RLS + GRANT

```sql
alter table exam_links enable row level security;

create policy "GV toan quyen tren link thuoc de cua minh"
  on exam_links for all to authenticated
  using      (exists (select 1 from exams e where e.id = exam_links.exam_id
                        and e.created_by = (select auth.uid())))
  with check (exists (select 1 from exams e where e.id = exam_links.exam_id
                        and e.created_by = (select auth.uid())));

grant select, insert, update, delete on exam_links to authenticated;
grant select, insert, update, delete on exam_links to service_role;
grant execute on function public.join_exam_link(uuid, text) to service_role;
```

`anon` KHÔNG được gì — học sinh đi qua Edge Function, không qua PostgREST.
Hàm KHÔNG grant cho `authenticated`/`anon`: allow-list ở `schema-invariants.sql` chỉ cho phép `exam_question_stats`.

### RPC

`join_exam_link(p_slug uuid, p_name text) returns jsonb`
→ `{ "token": "<uuid>", "rejoined": true|false }`

`security definer` + `set search_path = ''` + tên bảng ghi đủ `public.`.
`lower` / `btrim` / `regexp_replace` / `make_interval` thuộc `pg_catalog` nên trần được kể cả với `search_path = ''` (tiền lệ: `20260731095000_attempt_deadlines_function.sql:37-40`).

**Chuẩn hoá tên:** `lower(regexp_replace(btrim(x), '\s+', ' ', 'g'))` — hạ chữ thường + gộp khoảng trắng. **KHÔNG bỏ dấu** (quyết định #5): `unaccent` làm "Hòa" khớp "Hoa" — ghép sai người tệ hơn là bắt gõ lại.

**Thứ tự các bước (thứ tự này LÀ tính đúng):**

```
1. select ... from public.exam_links where slug = p_slug for update
   không thấy | revoked_at not null | now() >= expires_at        → LINK_INVALID
2. đọc exams: is_published = false                               → LINK_INVALID
   lấy created_by (chủ roster), duration_listening, duration_reading
3. khớp tên trong public.students:
     created_by = chủ đề
     AND (link.class_label is null OR s.class_label = link.class_label)
     AND norm(s.full_name) = norm(p_name)
   array_agg → rỗng: NAME_NOT_IN_ROSTER · >1: NAME_AMBIGUOUS
4. attempt CÙNG ĐỀ, cùng student, status in ('pending','in_progress'), expires_at > now()
     → rejoin_count += 1; return {token, rejoined:true}
5. attempt dưới CHÍNH LINK NÀY (mọi status)
     → rejoin_count += 1; return {token, rejoined:true}
6. uses >= max_uses                                              → LINK_FULL
7. insert exam_attempts (exam_id, student_id, link_id,
     expires_at = now() + make_interval(secs => dur_l + dur_r) + interval '30 minutes')
   update exam_links set uses = uses + 1
   return {token, rejoined:false}
```

Bước 7 để DB tự đặt `token` (`default gen_random_uuid()`) và `status` (`'pending'`) — không sinh ở tầng nào khác.

### Mã lỗi (ASCII thuần)

| Token | Khi nào | Edge Function dịch thành |
|---|---|---|
| `LINK_INVALID` | không tồn tại / đã rút / hết hạn / đề chưa mở | "Link không dùng được." — **KHÔNG phân biệt bốn lý do** |
| `LINK_FULL` | `uses >= max_uses` | "Link đã hết lượt. Báo giáo viên." |
| `NAME_NOT_IN_ROSTER` | không khớp roster | "Tên không có trong danh sách lớp. Gõ đúng như giáo viên đã nhập, có dấu." |
| `NAME_AMBIGUOUS` | ≥2 em cùng tên | "Có hai bạn cùng tên. Báo giáo viên." |

`LINK_FULL` và `NAME_*` phân biệt được là CÓ Ý: người gọi đã giữ link hợp lệ, nói rõ không lộ gì thêm, mà im lặng thì em ấy không biết phải làm gì. Bốn lý do của `LINK_INVALID` thì gộp — phân biệt là cho người dò slug biết họ đang dò đúng hướng.

**Thông báo KHÔNG bao giờ chứa tên nào trong roster** (quyết định #2: tên là credential).

## Related Code Files

**Tạo:**
- `supabase/migrations/2026080XXXXXXX_exam_links_and_join.sql`
- `supabase/tests/join-exam-link.sql`

**Sửa:**
- `supabase/tests/schema-invariants.sql:203` — thêm `'exam_links'` vào allow-list
- `package.json` — `test:join-link`, `test:join-link:remote`; nối vào `verify:all` và `verify:all:remote`

## Implementation Steps

1. Viết migration: DDL bảng + 2 cột + partial unique index + index `exam_links_exam_idx`
2. RLS policy + GRANT (bảng cho `authenticated`+`service_role`, function chỉ `service_role`)
3. Hàm `join_exam_link` theo đúng 7 bước trên; mọi `raise` ASCII dạng `TOKEN: mo ta`
4. Sửa `schema-invariants.sql:203` → allow-list 4 bảng
5. Viết `supabase/tests/join-exam-link.sql` cùng khuôn `edit-exam-group.sql` (transaction + rollback)
6. Thêm npm scripts; `npm run db:reset && npm run test:schema && npm run test:join-link`

## Todo List

- [ ] DDL `exam_links` + `link_id` + `rejoin_count` + partial unique
- [ ] RLS policy thừa hưởng từ đề
- [ ] GRANT bảng (`authenticated` + `service_role`), GRANT execute (`service_role` only)
- [ ] `join_exam_link` — 7 bước, đúng thứ tự
- [ ] `array_agg` cho khớp tên (KHÔNG `select into`)
- [ ] Sửa allow-list `schema-invariants.sql:203`
- [ ] `supabase/tests/join-exam-link.sql`
- [ ] npm scripts + nối vào `verify:all`
- [ ] `db:reset` → `test:schema` xanh → `test:join-link` xanh

## Success Criteria

Trong `supabase/tests/join-exam-link.sql`:

- [ ] Tên khớp, link hợp lệ → sinh attempt, `uses = 1`, `rejoin_count = 0`
- [ ] Gọi lại cùng tên → **cùng token**, `uses` VẪN 1, `rejoin_count = 1`
- [ ] `max_uses = 1`, em thứ hai → `LINK_FULL`
- [ ] `max_uses = 1` đã đầy, em thứ nhất gọi lại → **vào được** (resume trước cap)
- [ ] Tên lệch dấu → `NAME_NOT_IN_ROSTER`
- [ ] Tên đúng khác hoa/thường + thừa khoảng trắng → **vào được**
- [ ] Hai HS cùng tên chuẩn hoá → `NAME_AMBIGUOUS`, KHÔNG ghép bừa
- [ ] `revoked_at` khác null → `LINK_INVALID`
- [ ] `expires_at` quá khứ → `LINK_INVALID`
- [ ] `is_published = false` → `LINK_INVALID`
- [ ] `class_label` của link khác lớp của HS → `NAME_NOT_IN_ROSTER`
- [ ] Attempt `in_progress` dưới link ĐÃ RÚT + link mới → resume attempt cũ, link mới `uses = 0`
- [ ] Attempt đã `submitted` dưới link A, join lại link A → cùng token, KHÔNG attempt mới
- [ ] Attempt đã `submitted` dưới link A, join link B → attempt MỚI (thi lại)
- [ ] `insert exam_links` với `uses > max_uses` → `23514`
- [ ] Hai attempt cùng `(link_id, student_id)` → `23505`
- [ ] `delete exam_links` khi đã có attempt → `23503`
- [ ] `npm run test:schema` xanh (allow-list đã sửa, RLS bật, không TRUNCATE, `anon` trắng tay)

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Race 30 em → vượt cap | `for update` + CHECK `uses_within_cap` (DB là lớp cuối, không phải app) |
| Ghép sai người khi trùng tên | `array_agg` + đếm → `NAME_AMBIGUOUS`. Có test |
| Quên GRANT → chết im lặng | Test `test:schema` + bước 6 chạy thật |
| Non-ASCII trong `raise` → mất message | Chỉ ASCII; tiếng Việt ở phase 02 |
| Migration trên DB đang có attempt | `link_id` nullable, index là partial → attempt cũ vẫn hợp lệ |

## Security Considerations

- Hàm là `security definer` và đọc `students` — **KHÔNG** grant execute cho `anon`/`authenticated`. Allow-list ở `schema-invariants.sql` cưỡng chế.
- Hàm KHÔNG trả gì ngoài `token` + `rejoined`. Không trả tên, không trả danh sách, không trả nội dung đề → không có đường nào rò `correct_answer` (NEVER #1) qua lối này.
- `LINK_INVALID` gộp bốn lý do: không cho người dò slug biết mình dò đúng hướng.

## Next Steps

Phase 02 (`join-exam` Edge Function) gọi hàm này. Phase 04 (trang GV) chỉ cần bảng + RLS, chạy song song được.
