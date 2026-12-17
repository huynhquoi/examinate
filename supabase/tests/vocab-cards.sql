\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- expected = SQLSTATE prefix, optionally "SQLSTATE:message prefix" to also pin the message.
create or replace function pg_temp.want_error(sql text, label text, expected text) returns void as $f$
declare st text := split_part(expected, ':', 1); msg text := nullif(substr(expected, length(st) + 2), '');
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi — không có gì chặn]', false);
  exception when others then
    insert into _r values (label || case
      when left(sqlstate, length(st)) <> st or (msg is not null and sqlerrm not like msg || '%')
      then format(' [LỖI SAI LÝ DO: chờ %s, gặp %s — %s]', expected, sqlstate, sqlerrm) else '' end,
      left(sqlstate, length(st)) = st and (msg is null or sqlerrm like msg || '%'));
  end;
end $f$ language plpgsql;

create or replace function pg_temp.want_ok(sql text, label text) returns void as $f$
begin
  begin execute sql; insert into _r values (label, true);
  exception when others then insert into _r values (label || ' [' || sqlerrm || ']', false);
  end;
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at,
  updated_at, confirmation_token, recovery_token, email_change, email_change_token_current,
  email_change_token_new, phone_change, phone_change_token, reauthentication_token)
values ('aaaaaaaa-0000-4000-8000-0000000000e1', '00000000-0000-0000-0000-000000000000', 'authenticated',
  'authenticated', 'gv-vocab-test@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', '');

insert into exams (id, title, created_by) values
  ('eeeeeeee-0000-4000-8000-000000000001', '[VOCAB-TEST] Đề', 'aaaaaaaa-0000-4000-8000-0000000000e1');
insert into question_groups (id, exam_id, part, order_index) values
  ('eeeeeeee-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000001', 5, 0);
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
values ('eeeeeeee-0000-4000-8000-000000000003', 'eeeeeeee-0000-4000-8000-000000000002',
  'eeeeeeee-0000-4000-8000-000000000001', 5, 101, 'a', 'b', 'c', 'd', 'A');
insert into students (id, full_name, created_by)
select ('eeeeeeee-0000-4000-8000-0000000001' || s)::uuid, '[VOCAB-TEST] HS ' || s, 'aaaaaaaa-0000-4000-8000-0000000000e1'
  from unnest(array['0a', '0b', '0c', '0d']) s;
insert into vocab_decks (id, student_id, name) values
  ('eeeeeeee-0000-4000-8000-0000000002a1', 'eeeeeeee-0000-4000-8000-00000000010a', 'A1'),
  ('eeeeeeee-0000-4000-8000-0000000002a2', 'eeeeeeee-0000-4000-8000-00000000010a', 'A2'),
  ('eeeeeeee-0000-4000-8000-0000000002b1', 'eeeeeeee-0000-4000-8000-00000000010b', 'B1');

create or replace function pg_temp.card(p_student text, p_word text, p_deck text default null) returns uuid as $f$
  insert into vocab_cards (student_id, deck_id, word, source_kind)
  values (('eeeeeeee-0000-4000-8000-0000000001' || p_student)::uuid,
          case when p_deck is null then null else ('eeeeeeee-0000-4000-8000-0000000002' || p_deck)::uuid end,
          p_word, 'manual')
  returning id;
$f$ language sql;

-- ── Quyền ──
select pg_temp.want(not exists (select 1 from information_schema.role_table_grants where table_schema = 'public'
  and table_name in ('vocab_cards', 'vocab_decks') and grantee in ('anon', 'authenticated')),
  'GRANT: anon/authenticated không có quyền nào trên vocab_cards/vocab_decks');
select pg_temp.want((select count(*) from information_schema.role_table_grants where table_schema = 'public'
  and table_name in ('vocab_cards', 'vocab_decks') and grantee = 'service_role'
  and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 8, 'GRANT: service_role đủ 4 quyền trên 2 bảng');
select pg_temp.want((select bool_and(relrowsecurity) from pg_class where relname in ('vocab_cards', 'vocab_decks')
  and relnamespace = 'public'::regnamespace), 'RLS: bật trên 2 bảng');
select pg_temp.want(not exists (select 1 from pg_policy p join pg_class c on c.oid = p.polrelid
  where c.relname in ('vocab_cards', 'vocab_decks')), 'RLS: 2 bảng KHÔNG có policy nào (deny-all)');
select pg_temp.want(not has_function_privilege(r, f, 'execute'), format('EXECUTE: %s không gọi được %s', r, f))
  from unnest(array['anon', 'authenticated']) r,
       unnest(array['public.vocab_deck_summary(uuid)', 'public.vocab_enforce_student_cap()']) f;
select pg_temp.want(has_function_privilege('service_role', 'public.vocab_deck_summary(uuid)', 'execute'),
  'ĐỐI CHỨNG: service_role gọi được vocab_deck_summary');

-- ── Thẻ mới = newCard() của ts-fsrs@6.0.1 ──
do $$
declare v uuid := pg_temp.card('0a', 'fresh');
begin
  perform pg_temp.want((select stability = 0 and difficulty = 0 and state = 0 and schedule_status = 'new' and reps = 0
    and lapses = 0 and scheduled_days = 0 and learning_step = 0 and last_review_at is null and deck_id is null
    and due_at <= now() from vocab_cards where id = v), 'default thẻ mới khớp newCard(), deck_id null, đến hạn ngay');
end $$;

-- ── Trùng ──
do $$ begin perform pg_temp.card('0a', ' Allocate ', 'a1'); end $$;
select pg_temp.want_error($$ select pg_temp.card('0a', 'allocate') $$, 'từ trùng khác hoa thường/khoảng trắng, khác bộ → 23505', '23505');
select pg_temp.want_ok($$ select pg_temp.card('0b', 'allocate') $$, 'ĐỐI CHỨNG: em khác lưu cùng từ được');
select pg_temp.want_ok($$ insert into vocab_decks (student_id, name) values ('eeeeeeee-0000-4000-8000-00000000010a', ' Văn phòng ') $$, 'ĐỐI CHỨNG: tạo bộ');
select pg_temp.want_error($$ insert into vocab_decks (student_id, name) values ('eeeeeeee-0000-4000-8000-00000000010a', 'văn phòng') $$, 'bộ trùng tên cùng em → 23505', '23505');
select pg_temp.want_ok($$ insert into vocab_decks (student_id, name) values ('eeeeeeee-0000-4000-8000-00000000010b', 'văn phòng') $$, 'ĐỐI CHỨNG: em khác cùng tên bộ được');
select pg_temp.want_error(format($$ insert into vocab_decks (student_id, name) values ('eeeeeeee-0000-4000-8000-00000000010a', %L) $$, v), l, '23514')
  from (values ('   ', 'tên bộ rỗng → 23514'), (repeat('x', 41), 'tên bộ 41 ký tự → 23514')) t(v, l);

-- ── CHECK trên thẻ ──
select pg_temp.want_error(format($$ insert into vocab_cards (student_id, word, meaning, context_sentence, state, source_kind, exam_id)
  values ('eeeeeeee-0000-4000-8000-00000000010a', %s) $$, v), l, '23514')
  from (values
    ($$'  ', null, null, 0, 'manual', null$$, 'word rỗng → 23514'),
    ($$repeat('x', 61), null, null, 0, 'manual', null$$, 'word 61 ký tự → 23514'),
    ($$'m1', repeat('x', 301), null, 0, 'manual', null$$, 'meaning 301 → 23514'),
    ($$'m2', null, repeat('x', 301), 0, 'manual', null$$, 'context 301 → 23514'),
    ($$'m3', null, null, 4, 'manual', null$$, 'state 4 → 23514'),
    ($$'m4', null, null, 0, 'khac', null$$, 'source_kind lạ → 23514'),
    ($$'m5', null, null, 0, 'manual', 'eeeeeeee-0000-4000-8000-000000000001'$$, 'manual + exam_id → 23514')) t(v, l);

-- ── Bộ cùng chủ (FK kép) ──
select pg_temp.want_error($$ select pg_temp.card('0a', 'foreign-deck', 'b1') $$, 'thẻ em A gắn bộ em B (insert) → 23503', '23503');
select pg_temp.want_error($$ update vocab_cards set deck_id = 'eeeeeeee-0000-4000-8000-0000000002b1'
  where student_id = 'eeeeeeee-0000-4000-8000-00000000010a' and word = 'fresh' $$, 'thẻ em A gắn bộ em B (update) → 23503', '23503');

-- ── Xoá bộ: thẻ về chưa phân loại, lịch FSRS y nguyên ──
do $$
declare v uuid := pg_temp.card('0a', 'keep-schedule', 'a2'); r vocab_cards;
begin
  update vocab_cards set reps = 5, stability = 3.25, state = 2, due_at = '2030-01-01T00:00:00Z' where id = v;
  delete from vocab_decks where id = 'eeeeeeee-0000-4000-8000-0000000002a2';
  select * into r from vocab_cards where id = v;
  perform pg_temp.want(r.deck_id is null and r.student_id = 'eeeeeeee-0000-4000-8000-00000000010a' and r.reps = 5
    and r.stability = 3.25 and r.state = 2 and r.due_at = '2030-01-01T00:00:00Z', 'xoá bộ → deck_id null, student_id + FSRS y nguyên');
exception when others then perform pg_temp.want(false, 'xoá bộ thất bại: ' || left(sqlerrm, 90));
end $$;

-- ── FK nguồn ──
do $$
declare v uuid;
begin
  insert into vocab_cards (student_id, word, source_kind, exam_id, group_id, question_id)
  values ('eeeeeeee-0000-4000-8000-00000000010a', 'sourced', 'practice', 'eeeeeeee-0000-4000-8000-000000000001',
          'eeeeeeee-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000003') returning id into v;
  delete from questions where id = 'eeeeeeee-0000-4000-8000-000000000003';
  perform pg_temp.want((select question_id is null and group_id is not null from vocab_cards where id = v), 'xoá question → question_id null');
  delete from exams where id = 'eeeeeeee-0000-4000-8000-000000000001';
  perform pg_temp.want((select exam_id is null and group_id is null and question_id is null from vocab_cards where id = v),
    'xoá exam → 3 id null, thẻ còn (không CHECK nào chặn SET NULL)');
exception when others then perform pg_temp.want(false, 'FK nguồn thất bại: ' || left(sqlerrm, 90));
end $$;

-- ── vocab_deck_summary: em D, bộ D1 (2 thẻ, 1 đến hạn), chưa phân loại (1 đến hạn) ──
insert into vocab_decks (id, student_id, name) values ('eeeeeeee-0000-4000-8000-0000000002d1', 'eeeeeeee-0000-4000-8000-00000000010d', 'D1');
do $$ begin perform pg_temp.card('0d', 'd-due', 'd1'), pg_temp.card('0d', 'd-later', 'd1'), pg_temp.card('0d', 'u-due'); end $$;
update vocab_cards set due_at = now() + interval '1 day' where word = 'd-later';
select pg_temp.want((select array_agg(format('%s:%s/%s', coalesce(deck_id::text, 'null'), card_count, due_count) order by deck_id nulls last)
  from vocab_deck_summary('eeeeeeee-0000-4000-8000-00000000010d'))
  = array['eeeeeeee-0000-4000-8000-0000000002d1:2/1', 'null:1/1'], 'vocab_deck_summary đếm đúng theo bộ + hàng null');

-- ── Trần: em C 999 thẻ / 49 bộ (tắt trigger để chèn nhanh) ──
alter table vocab_cards disable trigger vocab_cards_student_cap;
alter table vocab_decks disable trigger vocab_decks_student_cap;
insert into vocab_cards (student_id, word, source_kind) select 'eeeeeeee-0000-4000-8000-00000000010c', 'w' || g, 'manual' from generate_series(1, 999) g;
insert into vocab_decks (student_id, name) select 'eeeeeeee-0000-4000-8000-00000000010c', 'deck ' || g from generate_series(1, 49) g;
alter table vocab_cards enable trigger vocab_cards_student_cap;
alter table vocab_decks enable trigger vocab_decks_student_cap;
select pg_temp.want_ok($$ select pg_temp.card('0c', 'w1000') $$, 'thẻ thứ 1000 vẫn lưu được');
select pg_temp.want_error($$ select pg_temp.card('0c', 'w1001') $$, 'thẻ thứ 1001 → VOCAB_CAP_REACHED', 'P0001:VOCAB_CAP_REACHED');
select pg_temp.want_ok($$ select pg_temp.card('0b', 'other-student') $$, 'ĐỐI CHỨNG: em khác vẫn lưu thẻ được');
select pg_temp.want_ok($$ insert into vocab_decks (student_id, name) values ('eeeeeeee-0000-4000-8000-00000000010c', 'deck 50') $$, 'bộ thứ 50 vẫn tạo được');
select pg_temp.want_error($$ insert into vocab_decks (student_id, name) values ('eeeeeeee-0000-4000-8000-00000000010c', 'deck 51') $$,
  'bộ thứ 51 → VOCAB_DECK_CAP_REACHED', 'P0001:VOCAB_DECK_CAP_REACHED');

-- ── Xoá học sinh → thẻ + bộ mất ──
delete from students where id = 'eeeeeeee-0000-4000-8000-00000000010a';
select pg_temp.want(not exists (select 1 from vocab_cards where student_id = 'eeeeeeee-0000-4000-8000-00000000010a')
  and not exists (select 1 from vocab_decks where student_id = 'eeeeeeee-0000-4000-8000-00000000010a'), 'xoá học sinh → CASCADE thẻ + bộ');

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_error($$ select 1 $$, 'PROBE-ok-path', '23514');
select pg_temp.want_error($$ select pg_temp.card('0c', 'w1002') $$, 'PROBE-msg', 'P0001:VOCAB_DECK_CAP_REACHED');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE%'), 'TỰ KIỂM: want/want_error ĐẾM FAIL khi sai (cả sai message)');
delete from _r where label like 'PROBE%';

do $$
declare r record; n int;
begin
  for r in select * from _r order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n from _r where not passed;
  if n > 0 then raise exception '% / % phép thử FAIL', n, (select count(*) from _r); end if;
  raise notice '';
  raise notice '  ✓ %/% phép thử vocab_cards/vocab_decks đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
