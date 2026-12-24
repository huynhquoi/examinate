\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to authenticated;

create or replace function pg_temp.want(cond boolean, label text, detail text default null)
  returns void as $f$
begin
  insert into _r values (label || coalesce(' — ' || detail, ''), coalesce(cond, false));
end $f$ language plpgsql;

create or replace function pg_temp.want_error(sql text, label text, expected_sqlstate text)
  returns void as $f$
declare actual text; msg text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi]', false);
  exception when others then
    actual := sqlstate;
    msg    := sqlerrm;
    if left(actual, length(expected_sqlstate)) = expected_sqlstate then
      insert into _r values (label, true);
    else
      insert into _r values (
        label || format(' [LỖI SAI LÝ DO: chờ %s, gặp %s — %s]', expected_sqlstate, actual, msg),
        false);
    end if;
  end;
end $f$ language plpgsql;

create or replace function pg_temp.want_ok(sql text, label text) returns void as $f$
begin
  begin execute sql; insert into _r values (label, true);
  exception when others then insert into _r values (label || ' [' || sqlerrm || ']', false); end;
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('aaaaaaaa-9000-4000-8000-00000000a001'::uuid, 'gv-a-hubtest@test.local'),
  ('bbbbbbbb-9000-4000-8000-00000000b001'::uuid, 'gv-b-hubtest@test.local')
) as u(id, email);

insert into profiles (user_id, role) values
  ('aaaaaaaa-9000-4000-8000-00000000a001', 'admin'),
  ('bbbbbbbb-9000-4000-8000-00000000b001', 'admin');

insert into exams (id, title, created_by) values
  ('a0000000-9000-4000-8000-00000000a001', '[HUBTEST] Đề của A', 'aaaaaaaa-9000-4000-8000-00000000a001'),
  ('b0000000-9000-4000-8000-00000000b001', '[HUBTEST] Đề của B', 'bbbbbbbb-9000-4000-8000-00000000b001');

\o /dev/null

select pg_temp.want((select count(*) from tags) = 8, 'seed đúng 8 tag', (select count(*)::text from tags));
select pg_temp.want(
  (select count(*) from tags where name in
    ('TOEIC', 'ETS 2020', 'ETS 2021', 'ETS 2022', 'ETS 2023', 'ETS 2024', 'ETS 2025', 'ETS 2026')) = 8,
  'đủ tên TOEIC + ETS 2020..2026');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-9000-4000-8000-00000000a001","role":"authenticated"}';

select pg_temp.want_error($$
  insert into tags (name) values ('toeic')
$$, 'tạo tag trùng tên khác hoa/thường (toeic vs TOEIC) → 23505 unique', '23505');

select pg_temp.want_ok($$
  insert into tags (name) values ('[HUBTEST] Tag riêng')
$$, 'GV tạo tag mới hợp lệ');

select pg_temp.want_error($$
  insert into exam_tags (exam_id, tag_id)
  values ('b0000000-9000-4000-8000-00000000b001', (select id from tags where name = 'TOEIC'))
$$, 'A KHÔNG gán được tag cho đề của B (WITH CHECK)', '42501');

select pg_temp.want_ok($$
  insert into exam_tags (exam_id, tag_id)
  values ('a0000000-9000-4000-8000-00000000a001', (select id from tags where name = 'TOEIC'))
$$, 'A gán được tag TOEIC cho đề của chính mình');
select pg_temp.want_ok($$
  insert into exam_tags (exam_id, tag_id)
  values ('a0000000-9000-4000-8000-00000000a001', (select id from tags where name = '[HUBTEST] Tag riêng'))
$$, 'A gán thêm tag riêng cho đề của chính mình (2 tag)');

set local "request.jwt.claims" = '{"sub":"bbbbbbbb-9000-4000-8000-00000000b001","role":"authenticated"}';
select pg_temp.want_ok($$
  insert into exam_tags (exam_id, tag_id)
  values ('b0000000-9000-4000-8000-00000000b001', (select id from tags where name = 'ETS 2024'))
$$, 'B gán được tag cho đề của chính mình');

delete from exam_tags where exam_id = 'a0000000-9000-4000-8000-00000000a001';

reset role;
select pg_temp.want(
  (select count(*) from exam_tags where exam_id = 'a0000000-9000-4000-8000-00000000a001') = 2,
  '2 tag của A KHÔNG bị B xoá (kiểm bằng quyền cao, sau reset role)');

select pg_temp.want(
  (select tags from practice_hub_page(null, '[HUBTEST] Đề của A', false, 20, 0)) @> '[{"name": "TOEIC"}]'::jsonb,
  'jsonb tags của A chứa TOEIC');
select pg_temp.want(
  (select tags from practice_hub_page(null, '[HUBTEST] Đề của A', false, 20, 0)) @> '[{"name": "[HUBTEST] Tag riêng"}]'::jsonb,
  'jsonb tags của A chứa tag riêng vừa tạo');
select pg_temp.want(
  (select jsonb_array_length(tags) from practice_hub_page(null, '[HUBTEST] Đề của A', false, 20, 0)) = 2,
  'đề A: đúng 2 tag, không thừa không thiếu');
select pg_temp.want(
  (select tags from practice_hub_page(null, '[HUBTEST] Đề của B', false, 20, 0)) @> '[{"name": "ETS 2024"}]'::jsonb,
  'đề B vẫn có tag ETS 2024 (DELETE của chính B không liên quan)');
select pg_temp.want(
  (select jsonb_array_length(tags) from practice_hub_page(null, '[HUBTEST] Đề của B', false, 20, 0)) = 1,
  'đề B: đúng 1 tag');

insert into exams (id, title, created_by)
select ('c0000000-9000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       '[HUBTEST-PAGE] Đề ' || lpad(n::text, 2, '0'),
       'aaaaaaaa-9000-4000-8000-00000000a001'
from generate_series(1, 25) as n;

insert into exams (id, title, created_by, is_disabled)
select ('c0000000-9000-4000-8000-' || lpad('9999', 12, '0'))::uuid,
       '[HUBTEST-PAGE] Đề ẩn', 'aaaaaaaa-9000-4000-8000-00000000a001', true;

select pg_temp.want(
  (select count(*) from practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 0)) = 20,
  'trang 1: đúng 20 đề');
select pg_temp.want(
  (select total_count from practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 0) limit 1) = 25,
  '25 đề HIỆN khớp (đề ẨN KHÔNG được tính vào 26)');
select pg_temp.want(
  (select count(*) from practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 20)) = 5,
  'trang 2 (offset 20): đúng 5 đề còn lại');
select pg_temp.want(
  not exists (
    select 1 from practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 0) p1
    join practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 20) p2 using (id)
  ),
  'trang 1 và trang 2 KHÔNG trùng đề nào');
select pg_temp.want(
  not exists (
    select 1 from practice_hub_page(null, '[HUBTEST-PAGE]', false, 50, 0)
    where id = ('c0000000-9000-4000-8000-' || lpad('9999', 12, '0'))::uuid
  ),
  'đề is_disabled=true KHÔNG xuất hiện dù khớp q');

insert into tags (name) values ('[HUBTEST-PAGE] TagX');
insert into exam_tags (exam_id, tag_id)
select ('c0000000-9000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       (select id from tags where name = '[HUBTEST-PAGE] TagX')
from (values (1), (2)) as v(n);

select pg_temp.want(
  (select count(*) from practice_hub_page(
    (select id from tags where name = '[HUBTEST-PAGE] TagX'), '[HUBTEST-PAGE]', false, 20, 0)) = 2,
  'lọc theo tag: đúng 2 đề mang tag đó');

insert into question_groups (exam_id, part, order_index, audio_url, audio_duration_seconds)
values (('c0000000-9000-4000-8000-' || lpad('3', 12, '0'))::uuid, 1, 0, 'fake/audio.mp3', 10);

select pg_temp.want(
  (select count(*) from practice_hub_page(null, '[HUBTEST-PAGE]', true, 20, 0)) = 1,
  'listening_only: đúng 1 đề có audio');
select pg_temp.want(
  (select has_listening from practice_hub_page(null, '[HUBTEST-PAGE]', true, 20, 0) limit 1) = true,
  'has_listening = true cho đề vừa gắn audio');

insert into exams (id, title, created_by) values
  ('c0000000-9000-4000-8000-0000e0000001', '[HUBTEST-ESCAPE] A%B', 'aaaaaaaa-9000-4000-8000-00000000a001'),
  ('c0000000-9000-4000-8000-0000e0000002', '[HUBTEST-ESCAPE] AxyzB', 'aaaaaaaa-9000-4000-8000-00000000a001'),
  ('c0000000-9000-4000-8000-0000e0000003', '[HUBTEST-ESCAPE] C_D', 'aaaaaaaa-9000-4000-8000-00000000a001'),
  ('c0000000-9000-4000-8000-0000e0000004', '[HUBTEST-ESCAPE] CqD', 'aaaaaaaa-9000-4000-8000-00000000a001');

select pg_temp.want(
  (select count(*) from practice_hub_page(null, 'A%B', false, 20, 0)) = 1,
  'q chứa "%" literal: CHỈ khớp đề có đúng chuỗi "A%B", không khớp "AxyzB"');
select pg_temp.want(
  exists (select 1 from practice_hub_page(null, 'A%B', false, 20, 0)
          where id = 'c0000000-9000-4000-8000-0000e0000001'),
  'đúng đề "A%B" nằm trong kết quả');

select pg_temp.want(
  (select count(*) from practice_hub_page(null, 'C_D', false, 20, 0)) = 1,
  'q chứa "_" literal: CHỈ khớp đề có đúng chuỗi "C_D", không khớp "CqD"');
select pg_temp.want(
  exists (select 1 from practice_hub_page(null, 'C_D', false, 20, 0)
          where id = 'c0000000-9000-4000-8000-0000e0000003'),
  'đúng đề "C_D" nằm trong kết quả');

insert into exams (id, title, created_by)
select ('c0000000-9000-4000-8000-' || lpad((200000 + n)::text, 12, '0'))::uuid,
       '[HUBTEST-CLAMP] Đề ' || lpad(n::text, 2, '0'),
       'aaaaaaaa-9000-4000-8000-00000000a001'
from generate_series(1, 55) as n;

select pg_temp.want(
  (select total_count from practice_hub_page(null, '[HUBTEST-CLAMP]', false, 1000, 0) limit 1) = 55,
  'total_count đúng 55 (không bị ảnh hưởng bởi limit kẹp)');
select pg_temp.want(
  (select count(*) from practice_hub_page(null, '[HUBTEST-CLAMP]', false, 1000, 0)) = 50,
  'p_limit = 1000 bị KẸP về 50, không trả 55 dòng');

-- practice_hub_tags: counts only visible exams, honours listening_only, matches practice_hub_page
insert into tags (name) values ('[HUBTEST-TAGS] Y'), ('[HUBTEST-TAGS] Rong');
insert into exam_tags (exam_id, tag_id)
select ('c0000000-9000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       (select id from tags where name = '[HUBTEST-TAGS] Y')
from (values (3), (4), (9999)) as v(n);

select pg_temp.want(
  (select exam_count from practice_hub_tags(false) where name = '[HUBTEST-TAGS] Y') = 2,
  'practice_hub_tags: 2 đề hiện + 1 đề ẩn gắn tag → đếm 2');
select pg_temp.want(
  (select exam_count from practice_hub_tags(true) where name = '[HUBTEST-TAGS] Y') = 1,
  'practice_hub_tags(listening_only): đề không audio KHÔNG được đếm');
select pg_temp.want(
  (select exam_count from practice_hub_tags(false) where name = '[HUBTEST-TAGS] Rong') = 0,
  'practice_hub_tags: tag không đề → 0 (vẫn có hàng)');
select pg_temp.want(
  (select exam_count from practice_hub_tags(true) where name = '[HUBTEST-TAGS] Y')
    = (select count(*) from practice_hub_page((select id from tags where name = '[HUBTEST-TAGS] Y'), null, true, 50, 0)),
  'practice_hub_tags khớp số đề practice_hub_page trả về (listening_only)');
select pg_temp.want(
  (select exam_count from practice_hub_tags(false) where name = '[HUBTEST-TAGS] Y')
    = (select count(*) from practice_hub_page((select id from tags where name = '[HUBTEST-TAGS] Y'), null, false, 50, 0)),
  'practice_hub_tags khớp số đề practice_hub_page trả về (tất cả)');
select pg_temp.want(
  not has_function_privilege('anon', 'public.practice_hub_tags(boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.practice_hub_tags(boolean)', 'execute')
  and has_function_privilege('service_role', 'public.practice_hub_tags(boolean)', 'execute'),
  'practice_hub_tags: chỉ service_role execute được');

\o

do $$
declare r record; n int;
begin
  for r in select * from _r order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n from _r where not passed;
  if n > 0 then raise exception '% / % phép thử FAIL', n, (select count(*) from _r); end if;
  raise notice '';
  raise notice '  ✓ %/% phép thử tags/exam_tags/practice_hub_page đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
