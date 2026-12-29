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
values ('aaaaaaaa-0000-4000-8000-0000000000e2', '00000000-0000-0000-0000-000000000000', 'authenticated',
  'authenticated', 'gv-vocab-books-test@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', '');

insert into students (id, full_name, created_by)
select ('eeeeeeee-0000-4000-8000-0000000003' || s)::uuid, '[BOOK-TEST] HS ' || s, 'aaaaaaaa-0000-4000-8000-0000000000e2'
  from unnest(array['0a', '0b', '0c', '0d']) s;

create or replace function pg_temp.st(s text) returns uuid as $f$
  select ('eeeeeeee-0000-4000-8000-0000000003' || s)::uuid $f$ language sql;
create or replace function pg_temp.words(variadic w text[]) returns jsonb as $f$
  select jsonb_agg(jsonb_build_object('word', x, 'meaning', 'nghĩa ' || x, 'level', 'B1', 'part', 5) order by o)
    from unnest(w) with ordinality t(x, o) $f$ language sql;
create or replace function pg_temp.apply(p_name text, p_words jsonb) returns jsonb as $f$
  select vocab_book_apply(p_name, p_words, 'aaaaaaaa-0000-4000-8000-0000000000e2') $f$ language sql;
create or replace function pg_temp.book(p_name text) returns uuid as $f$
  select id from vocab_books where name = p_name $f$ language sql;
create or replace function pg_temp.counts(d jsonb) returns text as $f$
  select format('%s/%s/%s/%s', d ->> 'added', d ->> 'changed', d ->> 'removed', d ->> 'unchanged') $f$ language sql;
create or replace function pg_temp.learn(s text, p_word text, p_due timestamptz) returns void as $f$
  insert into vocab_cards (student_id, word, meaning, source_kind, reps, state, due_at)
  values (pg_temp.st(s), p_word, 'nghĩa lúc học', 'book', 1, 1, p_due) $f$ language sql;

-- ── Quyền ──
select pg_temp.want(not exists (select 1 from information_schema.role_table_grants where table_schema = 'public'
  and table_name in ('vocab_books', 'vocab_book_words') and grantee in ('anon', 'authenticated')),
  'GRANT: anon/authenticated không có quyền nào trên 2 bảng');
select pg_temp.want((select bool_and(relrowsecurity) from pg_class where relname in ('vocab_books', 'vocab_book_words')
  and relnamespace = 'public'::regnamespace), 'RLS: bật trên 2 bảng');
select pg_temp.want(not exists (select 1 from pg_policy p join pg_class c on c.oid = p.polrelid
  where c.relname in ('vocab_books', 'vocab_book_words')), 'RLS: không policy nào (deny-all)');
select pg_temp.want(not has_function_privilege(r, p.oid, 'execute'), format('EXECUTE: %s không gọi được %s', r, p.proname))
  from unnest(array['anon', 'authenticated']) r, pg_proc p
 where p.pronamespace = 'public'::regnamespace and (p.proname like 'vocab\_book\_%' or p.proname in ('vocab_enforce_card_cap', 'vocab_drop_unfiled_book_card'));
select pg_temp.want((select count(*) from pg_proc where pronamespace = 'public'::regnamespace
  and proname like 'vocab\_book\_%' and has_function_privilege('service_role', oid, 'execute')) = 8,
  'ĐỐI CHỨNG: service_role gọi được cả 8 hàm');

-- ── Nhập mới, xem trước, nhập lại (chạy bằng service_role như Edge Function) ──
set local role service_role;
do $$
declare d jsonb; r jsonb; t timestamptz; n0 timestamptz;
begin
  d := public.vocab_book_diff('[T] Sổ 1', '[{"word":"alpha","meaning":"a"}]');
  if d ->> 'bookId' is not null or d ->> 'added' <> '1' then raise exception 'service_role diff sai: %', d; end if;
end $$;
reset role;
select pg_temp.want(true, 'service_role chạy được vocab_book_diff');
select pg_temp.want(not exists (select 1 from vocab_books where name = '[T] Sổ 1'), 'diff không ghi gì');

do $$
declare r jsonb; d jsonb; t timestamptz; v_id uuid;
begin
  r := pg_temp.apply('[T] Sổ 1', pg_temp.words('alpha', 'beta', 'gamma', 'delta'));
  perform pg_temp.want(pg_temp.counts(r) = '4/0/0/0' and (r ->> 'created')::boolean, 'nhập mới: 4 từ thêm, created');
  perform pg_temp.want((select word_count = 4 and not is_hidden from vocab_books where name = '[T] Sổ 1'), 'word_count = 4, sổ mới hiện ngay');
  select updated_at into t from vocab_books where name = '[T] Sổ 1';
  select id into v_id from vocab_book_words where book_id = pg_temp.book('[T] Sổ 1') and word = 'beta';

  r := pg_temp.apply(' [t] SỔ 1 ', pg_temp.words('alpha', 'beta', 'gamma', 'delta'));
  perform pg_temp.want(pg_temp.counts(r) = '0/0/0/4' and not (r ->> 'created')::boolean, 'nhập lại y hệt (tên khác hoa/khoảng trắng): 0 thay đổi');
  perform pg_temp.want((select updated_at = t from vocab_books where name = '[T] Sổ 1'), 'nhập lại y hệt: updated_at không đổi');

  d := vocab_book_diff('[T] Sổ 1', pg_temp.words('new', 'alpha', 'Beta', 'gamma'));
  r := pg_temp.apply('[T] Sổ 1', pg_temp.words('new', 'alpha', 'Beta', 'gamma'));
  perform pg_temp.want(pg_temp.counts(d) = '1/1/1/2' and pg_temp.counts(r) = pg_temp.counts(d),
    'cập nhật: xem trước = số ghi = 1 thêm/1 sửa/1 xoá/2 giữ (đổi vị trí không tính là sửa): ' || pg_temp.counts(d));
  perform pg_temp.want(d -> 'samples' = '{"added":["new"],"changed":["Beta"],"removed":["delta"]}', 'mẫu từ trong bản xem trước đúng');
  perform pg_temp.want((select array_agg(word order by position) from vocab_book_words where book_id = pg_temp.book('[T] Sổ 1'))
    = array['new', 'alpha', 'Beta', 'gamma'], 'thứ tự theo file mới, từ vắng mặt bị xoá');
  perform pg_temp.want((select word = 'Beta' from vocab_book_words where id = v_id), 'từ sửa giữ nguyên id');
  select updated_at into t from vocab_books where name = '[T] Sổ 1';
  r := pg_temp.apply('[T] Sổ 1', pg_temp.words('alpha', 'new', 'Beta', 'gamma'));
  perform pg_temp.want(pg_temp.counts(r) = '0/0/0/4' and (select updated_at > t from vocab_books where name = '[T] Sổ 1'),
    'chỉ đổi thứ tự: 0 thay đổi nhưng updated_at tăng');
  perform pg_temp.apply('[T] Sổ 1', pg_temp.words('new', 'alpha', 'Beta', 'gamma'));
  r := pg_temp.apply('[T] Trống', '[{"word":" x ","meaning":" m ","pos":"  ","level":""}]');
  perform pg_temp.want((select word = 'x' and meaning = 'm' and pos is null and level is null from vocab_book_words
    where book_id = pg_temp.book('[T] Trống')), 'ô trống → null, cắt khoảng trắng');
  delete from vocab_books where name = '[T] Trống';
end $$;

select pg_temp.want_error($$ select pg_temp.apply('[T] Lỗi', '[]') $$, 'file rỗng → BOOK_BAD_PAYLOAD', '22023:BOOK_BAD_PAYLOAD');
select pg_temp.want_error($$ select pg_temp.apply('  ', pg_temp.words('a')) $$, 'tên trống → BOOK_BAD_PAYLOAD', '22023:BOOK_BAD_PAYLOAD');
select pg_temp.want_error($$ select pg_temp.apply('[T] Lỗi', pg_temp.words('dup', 'DUP')) $$, 'từ trùng trong file, sổ mới → BOOK_DUPLICATE_WORD', '22023:BOOK_DUPLICATE_WORD');
select pg_temp.want_error($$ select pg_temp.apply('[T] Sổ 1', pg_temp.words('new', 'alpha', 'Beta', 'gamma')
  || '[{"word":"ALPHA","meaning":"khác"}]') $$, 'từ trùng, sổ đã có và bản đầu y hệt → BOOK_DUPLICATE_WORD', '22023:BOOK_DUPLICATE_WORD');
select pg_temp.want_error($$ select pg_temp.apply('[T] Lỗi', '[{"word":"ok","meaning":"m"},{"word":"bad","meaning":"m","level":"Z9"}]') $$,
  'cấp độ lạ → 23514', '23514');
select pg_temp.want_error($$ select pg_temp.apply('[T] Lỗi', '[{"word":"bad"}]') $$, 'thiếu nghĩa → 23502', '23502');
select pg_temp.want(pg_temp.book('[T] Lỗi') is null, 'file lỗi: không để lại sổ nào');
select pg_temp.want_error($$ insert into vocab_books (name) values ('[t] sổ 1 ') $$, 'trùng tên sổ khác hoa thường → 23505', '23505');

-- ── Tiến độ ──
do $$
declare s1 uuid := pg_temp.book('[T] Sổ 1'); s2 uuid;
begin
  perform pg_temp.apply('[T] Sổ 2', pg_temp.words('ALPHA', 'omega'));
  s2 := pg_temp.book('[T] Sổ 2');
  perform pg_temp.learn('0a', 'alpha', now() - interval '1 minute');
  perform pg_temp.learn('0a', 'gamma', now() + interval '1 day');
  insert into vocab_cards (student_id, word, source_kind) values (pg_temp.st('0a'), 'new', 'manual');
  perform pg_temp.want((select array_agg(format('%s:%s/%s/%s', name, learned_count, due_count, word_count) order by name)
    from vocab_book_list(pg_temp.st('0a')) where name like '[T]%') = array['[T] Sổ 1:2/1/4', '[T] Sổ 2:1/1/2'],
    'tiến độ: học ở sổ này thì sổ kia cũng tính; thẻ tự thêm chưa ôn không tính');
  perform pg_temp.want((select bool_and(learned_count = 0 and due_count = 0) from vocab_book_list(pg_temp.st('0b'))),
    'em khác: tiến độ 0');
  perform pg_temp.want((select array_agg(word order by position) from vocab_book_words_for(pg_temp.st('0a'), s1) where not learned)
    = array['new', 'Beta'], 'từ chưa học: không thẻ, hoặc thẻ reps = 0');
  perform pg_temp.want((select array_agg(word) from vocab_book_words_for(pg_temp.st('0a'), s1) where due) = array['alpha'], 'cờ due đúng');
  perform pg_temp.want((select array_agg(word) from vocab_book_due(pg_temp.st('0a'), s2)) = array['alpha'], 'ôn theo sổ: chỉ từ đến hạn của sổ đó');
  perform pg_temp.want(not exists (select 1 from vocab_book_due(pg_temp.st('0b'), s2)), 'ôn theo sổ: em khác không thấy thẻ của em này');
  perform pg_temp.want((select array_agg(format('%s/%s', card_count, due_count)) from vocab_deck_summary(pg_temp.st('0a'))) = array['1/1'],
    'vocab_deck_summary bỏ qua thẻ sổ');

  update vocab_books set is_hidden = true where id = s2;
  perform pg_temp.want(not exists (select 1 from vocab_book_list(pg_temp.st('0a')) where id = s2)
    and not exists (select 1 from vocab_book_words_for(pg_temp.st('0a'), s2))
    and not exists (select 1 from vocab_book_due(pg_temp.st('0a'), s2)), 'sổ ẩn: cả 3 RPC đọc không trả gì');
  perform pg_temp.want((select count(*) from vocab_cards where student_id = pg_temp.st('0a')) = 3, 'ẩn sổ: thẻ còn nguyên');

  perform pg_temp.apply('[T] Sổ 1', '[{"word":"alpha","meaning":"nghĩa mới"}]');
  perform pg_temp.want((select meaning = 'nghĩa lúc học' and reps = 1 from vocab_cards where student_id = pg_temp.st('0a') and word = 'alpha')
    and exists (select 1 from vocab_cards where student_id = pg_temp.st('0a') and word = 'gamma'),
    'nhập lại: thẻ giữ nguyên, kể cả từ đã bị xoá khỏi sổ');
  delete from vocab_books where id = s1;
  perform pg_temp.want(not exists (select 1 from vocab_book_words where book_id = s1)
    and (select count(*) from vocab_cards where student_id = pg_temp.st('0a')) = 3, 'xoá sổ: từ mất theo, thẻ còn');
end $$;

-- ── CHECK thẻ sổ ──
insert into vocab_decks (id, student_id, name) values ('eeeeeeee-0000-4000-8000-0000000004a1', pg_temp.st('0b'), 'B');
select pg_temp.want_ok($$ insert into vocab_cards (student_id, deck_id, word, source_kind, reps)
  values (pg_temp.st('0b'), 'eeeeeeee-0000-4000-8000-0000000004a1', 'filed-new', 'book', 0),
         (pg_temp.st('0b'), 'eeeeeeee-0000-4000-8000-0000000004a1', 'filed-learnt', 'book', 2) $$, 'thẻ sổ nằm được trong bộ riêng');
select pg_temp.want((select array_agg(card_count) from vocab_deck_summary(pg_temp.st('0b'))) = array[2],
  'vocab_deck_summary đếm thẻ sổ đã xếp bộ');
delete from vocab_decks where id = 'eeeeeeee-0000-4000-8000-0000000004a1';
select pg_temp.want((select array_agg(word) from vocab_cards where student_id = pg_temp.st('0b') and word like 'filed-%') = array['filed-learnt'],
  'xoá bộ: thẻ sổ chưa học bị bỏ, thẻ đã học còn');
insert into exams (id, title, created_by)
values ('eeeeeeee-0000-4000-8000-0000000005a1', '[BOOK-TEST] Đề', 'aaaaaaaa-0000-4000-8000-0000000000e2');
select pg_temp.want_error($$ insert into vocab_cards (student_id, exam_id, word, source_kind)
  values (pg_temp.st('0b'), 'eeeeeeee-0000-4000-8000-0000000005a1', 'x', 'book') $$, 'thẻ sổ gắn đề nguồn → 23514', '23514:');

-- ── Trần: em C có 999 từ tự thêm, em D có 1000 thẻ sổ ──
alter table vocab_cards disable trigger vocab_cards_student_cap;
insert into vocab_cards (student_id, word, source_kind) select pg_temp.st('0c'), 'w' || g, 'manual' from generate_series(1, 999) g;
alter table vocab_cards enable trigger vocab_cards_student_cap;
insert into vocab_cards (student_id, word, source_kind, reps) select pg_temp.st('0d'), 'b' || g, 'book', 1 from generate_series(1, 1000) g;
select pg_temp.want_ok($$ insert into vocab_cards (student_id, word, source_kind) values (pg_temp.st('0d'), 'own', 'manual') $$,
  '1000 thẻ sổ không chiếm chỗ của từ tự thêm');
select pg_temp.want_ok($$ insert into vocab_cards (student_id, word, source_kind) select pg_temp.st('0c'), v, 'book' from unnest(array['b1', 'b2']) v $$,
  'thẻ sổ thêm được khi gần đủ trần');
select pg_temp.want_ok($$ update vocab_cards set source_kind = 'manual' where student_id = pg_temp.st('0c') and word = 'b1' $$,
  'đổi thẻ sổ thành từ tự thêm: đúng thẻ thứ 1000 được');
select pg_temp.want_error($$ update vocab_cards set source_kind = 'manual' where student_id = pg_temp.st('0c') and word = 'b2' $$,
  'đổi thẻ sổ khi đã đủ 1000 → VOCAB_CAP_REACHED', 'P0001:VOCAB_CAP_REACHED');
select pg_temp.want_ok($$ insert into vocab_cards (student_id, word, source_kind) values (pg_temp.st('0c'), 'b3', 'book') $$,
  'đủ trần vẫn học được từ trong sổ');
select pg_temp.want_ok($$ update vocab_cards set source_kind = 'practice', reps = 2 where student_id = pg_temp.st('0c') and word = 'w1' $$,
  'ĐỐI CHỨNG: sửa từ tự thêm khi đủ trần không bị chặn');

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_error($$ select 1 $$, 'PROBE-ok-path', '23514');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE%'), 'TỰ KIỂM: want/want_error ĐẾM FAIL khi sai');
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
  raise notice '  ✓ %/% phép thử sổ từ dùng chung đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
