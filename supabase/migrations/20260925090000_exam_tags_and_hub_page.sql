-- Tag đề + hub phân trang/lọc/tìm SERVER-SIDE. Phase 02 của
-- plans/260923-1557-chuyen-app-sang-luyen-tap/phase-02-tag-hub-trang-de-dap-an.md
-- (Key Insight 1, 6). Xem brainstorm A3, B4.
--
-- ─── VÌ SAO TAG TOÀN CỤC, KHÔNG `created_by` ────────────────────────────────
--
-- Một GV, đăng ký tắt (CLAUDE.md §9) — `authenticated` LÀ GV. Tag theo kiểu
-- TOEIC/ETS-năm là metadata mô tả ĐỀ, không phải tài sản riêng của một tài khoản.
-- Unique theo `lower(name)`: tạo "TOEIC" rồi "toeic" phải cùng một hàng, không
-- phải hai tag trùng nghĩa hiển thị lẫn lộn trên thanh lọc.
--
-- ─── VÌ SAO MỘT RPC `practice_hub_page`, KHÔNG PHẢI NHIỀU TRUY VẤN Ở EDGE ────
--
-- Lọc tag + tìm tên + đếm tổng + gộp parts/has_listening/question_count phải nằm
-- CHUNG một round-trip DB, trả ĐÚNG ≤ 20 hàng (`limit` kẹp 50) kèm
-- `count(*) over ()` cho tổng — không phải kéo N đề về Edge Function rồi cắt.
-- Đây là bài học của `practice_hub_exam_parts` (migration 20260923090000): gộp Ở
-- POSTGRES là cách duy nhất không chạm trần 1000 hàng của PostgREST khi bộ đề lớn
-- lên (`verify:row-cap`). Hàm đó DROP ở đây — contract mới thay hẳn, không cộng
-- thêm.

-- ════════════════════════════════════════════════════════════════════════════
-- tags + exam_tags
-- ════════════════════════════════════════════════════════════════════════════
create table public.tags (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

comment on table public.tags is
  'Tag mo ta de (TOEIC, ETS 2020...). Toan cuc, khong created_by - mot GV.';

-- Unique theo dang chuan hoa chu thuong: "TOEIC" va "toeic" la MOT tag.
create unique index tags_name_ci_uniq on public.tags (lower(name));

create table public.exam_tags (
  exam_id uuid not null references public.exams (id) on delete cascade,
  tag_id  uuid not null references public.tags (id)  on delete cascade,
  primary key (exam_id, tag_id)
);

comment on table public.exam_tags is 'Gan tag cho de - N-N.';

create index exam_tags_tag_idx on public.exam_tags (tag_id);

-- Seed TOEIC + ETS 2020...2026 (Overview phase 02). `on conflict do nothing`:
-- migration chạy lại (vd. `db reset`) không được lỗi trùng.
insert into public.tags (name) values
  ('TOEIC'), ('ETS 2020'), ('ETS 2021'), ('ETS 2022'),
  ('ETS 2023'), ('ETS 2024'), ('ETS 2025'), ('ETS 2026')
on conflict do nothing;

alter table public.tags enable row level security;
alter table public.exam_tags enable row level security;

-- `authenticated` = GV (đăng ký tự do đã tắt, CLAUDE.md §9). `service_role` (Edge
-- Function học sinh) đọc `tags` qua GRANT riêng — `anon` KHÔNG được gì cả trên cả
-- hai bảng (verify:lockdown, verify:rls).
grant select, insert on public.tags to authenticated;
grant select, insert, delete on public.exam_tags to authenticated;
-- KHÔNG `grant all` — nó cấp cả TRUNCATE, thứ RLS không cản được (migration
-- 20260731090000). Liệt kê tường minh từng quyền, cùng khuôn mọi bảng
-- `service_role` khác (vd. `practice_attempts` ở 20260805180000).
grant select, insert, update, delete on public.tags to service_role;
grant select, insert, update, delete on public.exam_tags to service_role;

create policy "GV doc/them tag" on public.tags for all to authenticated
  using (true) with check (true);

-- GV chỉ gán/gỡ tag cho ĐỀ CỦA MÌNH — GV A không đụng được đề của GV B, dù tag là
-- toàn cục.
create policy "GV gan tag cho de cua minh" on public.exam_tags for all to authenticated
  using (exists (
    select 1 from public.exams e where e.id = exam_id and e.created_by = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.exams e where e.id = exam_id and e.created_by = (select auth.uid())
  ));

-- ════════════════════════════════════════════════════════════════════════════
-- practice_hub_page — thay hẳn practice_hub_exam_parts (drop)
-- ════════════════════════════════════════════════════════════════════════════
drop function public.practice_hub_exam_parts(uuid[]);

-- `language sql` (không phải plpgsql): toàn bộ thân hàm là MỘT truy vấn, không có
-- nhánh điều kiện thủ tục nào cần tới plpgsql.
create function public.practice_hub_page(
  p_tag_id          uuid,
  p_query           text,
  p_listening_only  boolean,
  p_limit           integer,
  p_offset          integer
)
returns table (
  id             uuid,
  title          text,
  tags           jsonb,
  parts          smallint[],
  has_listening  boolean,
  question_count integer,
  total_count    bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select e.id, e.title, e.created_at
    from public.exams e
    where e.is_disabled = false
      and (
        p_tag_id is null
        or exists (
          select 1 from public.exam_tags et
          where et.exam_id = e.id and et.tag_id = p_tag_id
        )
      )
      and (
        p_query is null
        or btrim(p_query) = ''
        -- Escape `\` `%` `_` TRƯỚC khi ghép wildcard — chuỗi tìm chứa các ký tự
        -- này (vd. tên đề có dấu gạch dưới) không được biến thành wildcard thật.
        -- Thứ tự bắt buộc: escape `\` trước, rồi mới escape `%`/`_` (không thì tự
        -- nhân đôi backslash vừa chèn).
        or e.title ilike (
          '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
        ) escape '\'
      )
  ),
  groups_agg as (
    select
      g.exam_id,
      array_agg(distinct g.part order by g.part) as parts,
      bool_or(g.audio_url is not null) as has_listening
    from public.question_groups g
    where g.exam_id in (select b.id from base b)
    group by g.exam_id
  ),
  questions_agg as (
    select q.exam_id, count(*)::integer as question_count
    from public.questions q
    where q.exam_id in (select b.id from base b)
    group by q.exam_id
  ),
  tags_agg as (
    select
      et.exam_id,
      jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name) as tags
    from public.exam_tags et
    join public.tags t on t.id = et.tag_id
    where et.exam_id in (select b.id from base b)
    group by et.exam_id
  ),
  merged as (
    select
      b.id,
      b.title,
      b.created_at,
      coalesce(ta.tags, '[]'::jsonb) as tags,
      coalesce(ga.parts, array[]::smallint[]) as parts,
      coalesce(ga.has_listening, false) as has_listening,
      coalesce(qa.question_count, 0) as question_count
    from base b
    left join groups_agg ga on ga.exam_id = b.id
    left join questions_agg qa on qa.exam_id = b.id
    left join tags_agg ta on ta.exam_id = b.id
  ),
  filtered as (
    select * from merged m
    where (not p_listening_only) or m.has_listening
  )
  select
    f.id, f.title, f.tags, f.parts, f.has_listening, f.question_count,
    -- Tổng số đề khớp lọc, tính TRƯỚC limit/offset (window function chạy trước
    -- LIMIT trong pipeline thực thi) — client dựng số trang từ MỘT round-trip.
    count(*) over ()::bigint as total_count
  from filtered f
  order by f.created_at desc, f.id
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

comment on function public.practice_hub_page(uuid, text, boolean, integer, integer) is
  'Hub luyen tap: loc tag/is_disabled/ten de, gop parts/has_listening/question_count, dem tong. MOT round-trip.';

-- Chỉ `service_role` (Edge Function `practice-hub`) gọi được — không grant
-- `authenticated`/`anon`, nên allow-list ở `supabase/tests/schema-invariants.sql`
-- không phải sửa cho hàm này.
revoke all on function public.practice_hub_page(uuid, text, boolean, integer, integer)
  from public, anon, authenticated;
grant execute on function public.practice_hub_page(uuid, text, boolean, integer, integer)
  to service_role;
