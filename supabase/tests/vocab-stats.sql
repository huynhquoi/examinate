\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values
  ('ffffffff-0000-4000-8000-0000000000e0', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-vocab-stats@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

insert into students (id, full_name, created_by) values
  ('ffffffff-0000-4000-8000-0000000000c1', 'HS thử từ vựng 1', 'ffffffff-0000-4000-8000-0000000000e0'),
  ('ffffffff-0000-4000-8000-0000000000c2', 'HS thử từ vựng 2', 'ffffffff-0000-4000-8000-0000000000e0'),
  ('ffffffff-0000-4000-8000-0000000000c3', 'HS thử từ vựng 3', 'ffffffff-0000-4000-8000-0000000000e0');

-- Pinned "now": 2026-06-10 10:00 Asia/Saigon, so the 14-day window is 2026-05-28 .. 2026-06-10.
-- Student 1: 2 due (one exactly at now), 2 learning (state 0 and 1, future), 1 relearning, 3 remembered (state 2, future).
insert into vocab_cards (id, student_id, word, source_kind, due_at, state) values
  ('ffffffff-0000-4000-8000-000000000101', 'ffffffff-0000-4000-8000-0000000000c1', 'w-due-past',  'manual', '2026-06-09T03:00:00Z', 2),
  ('ffffffff-0000-4000-8000-000000000102', 'ffffffff-0000-4000-8000-0000000000c1', 'w-due-now',   'manual', '2026-06-10T03:00:00Z', 1),
  ('ffffffff-0000-4000-8000-000000000103', 'ffffffff-0000-4000-8000-0000000000c1', 'w-new',       'manual', '2026-06-10T03:00:01Z', 0),
  ('ffffffff-0000-4000-8000-000000000104', 'ffffffff-0000-4000-8000-0000000000c1', 'w-learning',  'manual', '2026-06-11T03:00:00Z', 1),
  ('ffffffff-0000-4000-8000-000000000105', 'ffffffff-0000-4000-8000-0000000000c1', 'w-relearn',   'manual', '2026-06-12T03:00:00Z', 3),
  ('ffffffff-0000-4000-8000-000000000106', 'ffffffff-0000-4000-8000-0000000000c1', 'w-mem-1',     'manual', '2026-06-20T03:00:00Z', 2),
  ('ffffffff-0000-4000-8000-000000000107', 'ffffffff-0000-4000-8000-0000000000c1', 'w-mem-2',     'manual', '2026-07-20T03:00:00Z', 2),
  ('ffffffff-0000-4000-8000-000000000108', 'ffffffff-0000-4000-8000-0000000000c1', 'w-mem-3',     'manual', '2026-06-10T03:00:01Z', 2),
  ('ffffffff-0000-4000-8000-000000000201', 'ffffffff-0000-4000-8000-0000000000c2', 'other-card',  'manual', '2026-06-01T03:00:00Z', 2);

insert into vocab_review_events (student_id, card_id, reviewed_at) values
  -- 00:00:00 Saigon on 06-10 (first instant of today) x2, 23:59:59 Saigon on 06-09 x1
  ('ffffffff-0000-4000-8000-0000000000c1', null, '2026-06-09T17:00:00Z'),
  ('ffffffff-0000-4000-8000-0000000000c1', null, '2026-06-10T01:00:00Z'),
  ('ffffffff-0000-4000-8000-0000000000c1', null, '2026-06-09T16:59:59Z'),
  -- first instant of the window (05-28 00:00 Saigon) counts; one second before does not
  ('ffffffff-0000-4000-8000-0000000000c1', null, '2026-05-27T17:00:00Z'),
  ('ffffffff-0000-4000-8000-0000000000c1', null, '2026-05-27T16:59:59Z'),
  -- after pinned now: ignored
  ('ffffffff-0000-4000-8000-0000000000c1', null, '2026-06-10T03:00:01Z'),
  ('ffffffff-0000-4000-8000-0000000000c2', null, '2026-06-10T01:00:00Z');

create or replace function pg_temp.s(sid text) returns jsonb as $f$
  select public.vocab_stats(sid::uuid, '2026-06-10T03:00:00Z');
$f$ language sql;
create or replace function pg_temp.day(j jsonb, d text) returns int as $f$
  select (e ->> 'count')::int from jsonb_array_elements(j -> 'reviewsPerDay') e where e ->> 'day' = d;
$f$ language sql;

select pg_temp.want(
  (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'total')::int = 8
  and (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'due')::int = 2
  and (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'learning')::int = 3
  and (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'remembered')::int = 3,
  'status: total 8 = due 2 (kể cả due_at = now) + learning 3 (state 0/1/3, tương lai) + remembered 3');
select pg_temp.want(
  (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'due')::int
  + (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'learning')::int
  + (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'remembered')::int
  = (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'total')::int,
  'status: ba nhóm loại trừ nhau và cộng đủ total');
select pg_temp.want(
  jsonb_array_length(pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') -> 'reviewsPerDay') = 14
  and (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') -> 'reviewsPerDay' -> 0 ->> 'day') = '2026-05-28'
  and (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') -> 'reviewsPerDay' -> 13 ->> 'day') = '2026-06-10',
  'reviewsPerDay: đủ 14 ngày liên tục, 05-28 → 06-10 (giờ Asia/Saigon)');
select pg_temp.want(
  pg_temp.day(pg_temp.s('ffffffff-0000-4000-8000-0000000000c1'), '2026-06-10') = 2
  and pg_temp.day(pg_temp.s('ffffffff-0000-4000-8000-0000000000c1'), '2026-06-09') = 1,
  'reviewsPerDay: 00:00 Saigon thuộc ngày mới, 23:59:59 thuộc ngày cũ; event sau now bị loại');
select pg_temp.want(
  pg_temp.day(pg_temp.s('ffffffff-0000-4000-8000-0000000000c1'), '2026-05-28') = 1,
  'reviewsPerDay: mốc đầu cửa sổ (05-28 00:00 Saigon) được tính, 1 giây trước thì không');
select pg_temp.want(
  (select sum((e ->> 'count')::int) from jsonb_array_elements(pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') -> 'reviewsPerDay') e) = 4
  and pg_temp.day(pg_temp.s('ffffffff-0000-4000-8000-0000000000c1'), '2026-06-05') = 0,
  'reviewsPerDay: ngày không ôn trả 0, tổng 4');
select pg_temp.want(
  (pg_temp.s('ffffffff-0000-4000-8000-0000000000c2') ->> 'total')::int = 1
  and pg_temp.day(pg_temp.s('ffffffff-0000-4000-8000-0000000000c2'), '2026-06-10') = 1
  and (pg_temp.s('ffffffff-0000-4000-8000-0000000000c1') ->> 'total')::int = 8,
  'cô lập: mỗi em chỉ thấy thẻ và event của mình');
select pg_temp.want(
  (pg_temp.s('ffffffff-0000-4000-8000-0000000000c3') ->> 'total')::int = 0
  and jsonb_array_length(pg_temp.s('ffffffff-0000-4000-8000-0000000000c3') -> 'reviewsPerDay') = 14
  and pg_temp.day(pg_temp.s('ffffffff-0000-4000-8000-0000000000c3'), '2026-06-10') = 0,
  'em chưa có thẻ: toàn 0, vẫn đủ 14 ngày');
select pg_temp.want(
  not has_function_privilege('anon', 'public.vocab_stats(uuid, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.vocab_stats(uuid, timestamptz)', 'execute')
  and has_function_privilege('service_role', 'public.vocab_stats(uuid, timestamptz)', 'execute'),
  'privileges: anon/authenticated không execute, service_role có');

do $$
declare r record; n int;
begin
  for r in select * from _r order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n from _r where not passed;
  if n > 0 then raise exception '% / % phép thử FAIL', n, (select count(*) from _r); end if;
  raise notice '';
  raise notice '  ✓ %/% phép thử vocab-stats đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
