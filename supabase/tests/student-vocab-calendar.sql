\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to authenticated, anon;

create function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

create function pg_temp.id(kind text, n integer) returns uuid as $f$
  select ('cb' || lpad(to_hex(ascii(kind)), 6, '0') || '-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$f$ language sql immutable;

create function pg_temp.act_as(n integer) returns void as $f$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('u', n), 'role', 'authenticated')::text, true);
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select pg_temp.id('u', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'sv-' || n || '@test.local', 'x', now(), now(), now()
from generate_series(1, 7) n;

-- 1 admin, 2 class teacher, 3 other teacher, 4 the student, 5 disabled teacher, 6 another student, 7 no profile.
insert into profiles (user_id, role, is_disabled) values
  (pg_temp.id('u', 1), 'admin', false), (pg_temp.id('u', 2), 'teacher', false), (pg_temp.id('u', 3), 'teacher', false),
  (pg_temp.id('u', 4), 'student', false), (pg_temp.id('u', 5), 'teacher', true), (pg_temp.id('u', 6), 'student', false);
insert into classes (id, name, teacher_id) values
  (pg_temp.id('c', 1), 'sv lớp 1', pg_temp.id('u', 2)),
  (pg_temp.id('c', 2), 'sv lớp 2', pg_temp.id('u', 3)),
  (pg_temp.id('c', 3), 'sv lớp khoá', pg_temp.id('u', 5));
insert into students (id, full_name, created_by, user_id, class_id) values
  (pg_temp.id('s', 1), 'Em Một', pg_temp.id('u', 1), pg_temp.id('u', 4), pg_temp.id('c', 1)),
  (pg_temp.id('s', 2), 'Em Hai', pg_temp.id('u', 1), pg_temp.id('u', 6), pg_temp.id('c', 1)),
  (pg_temp.id('s', 3), 'Em Lớp Khoá', pg_temp.id('u', 1), null, pg_temp.id('c', 3)),
  (pg_temp.id('s', 4), 'Cô Giáo', pg_temp.id('u', 1), pg_temp.id('u', 2), null);

create function pg_temp.vn(days integer, clock time) returns timestamptz as $f$
  select ((now() at time zone 'Asia/Saigon')::date + days + clock) at time zone 'Asia/Saigon'
$f$ language sql stable;

insert into exams (id, title, created_by) values (pg_temp.id('e', 1), 'SV đề', pg_temp.id('u', 1));
insert into question_groups (id, exam_id, part, order_index) values (pg_temp.id('g', 1), pg_temp.id('e', 1), 1, 0);

-- Two overdue, one due just before the next VN midnight, one just after, one on the 7th day, one past the window.
insert into vocab_cards (student_id, word, meaning, source_kind, due_at, state, reps, last_review_at) values
  (pg_temp.id('s', 1), 'svtest-tumat-1', 'nghiamat', 'manual', now() - interval '40 days', 2, 3, now() - interval '50 days'),
  (pg_temp.id('s', 1), 'svtest-tumat-2', 'nghiamat', 'manual', now() - interval '1 second', 1, 1, now() - interval '1 day'),
  (pg_temp.id('s', 1), 'svtest-tumat-3', 'nghiamat', 'manual', pg_temp.vn(0, '23:59:59.9'), 1, 1, now()),
  (pg_temp.id('s', 1), 'svtest-tumat-4', 'nghiamat', 'manual', pg_temp.vn(1, '00:00'), 2, 1, now()),
  (pg_temp.id('s', 1), 'svtest-tumat-5', 'nghiamat', 'manual', pg_temp.vn(6, '23:59:59'), 2, 1, now()),
  (pg_temp.id('s', 1), 'svtest-tumat-6', 'nghiamat', 'manual', pg_temp.vn(7, '00:00'), 2, 1, now()),
  (pg_temp.id('s', 2), 'svtest-tumat-1', 'nghiamat', 'manual', now(), 2, 1, now());

-- Reviews on both sides of a VN midnight; the unrated one predates the column.
insert into vocab_review_events (student_id, rating, reviewed_at) values
  (pg_temp.id('s', 1), 1, pg_temp.vn(-1, '23:59:59')), (pg_temp.id('s', 1), 3, pg_temp.vn(-1, '00:00')),
  (pg_temp.id('s', 1), 3, pg_temp.vn(-2, '23:59:59')), (pg_temp.id('s', 1), null, pg_temp.vn(-2, '10:00')),
  (pg_temp.id('s', 2), 4, pg_temp.vn(-1, '10:00'));

insert into practice_attempts (exam_id, student_id, scope, started_at, submitted_at) values
  (pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', pg_temp.vn(-84, '00:00'), pg_temp.vn(-83, '00:00')),
  (pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', pg_temp.vn(-84, '00:00'), pg_temp.vn(-84, '23:59:59')),
  (pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', pg_temp.vn(-1, '00:00'), pg_temp.vn(-1, '09:00')),
  (pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', pg_temp.vn(-1, '00:00'), pg_temp.vn(-1, '10:00')),
  (pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', now(), null);
-- One session checked three times on one day, and again on the next.
insert into study_sessions (id, student_id, exam_id, parts, total_count, done_count, correct_count)
values (pg_temp.id('n', 1), pg_temp.id('s', 1), pg_temp.id('e', 1), '{1}', 6, 4, 0);
insert into study_checks (student_id, session_id, exam_id, group_id, part, question_count, correct_count, seconds, checked_at)
select pg_temp.id('s', 1), pg_temp.id('n', 1), pg_temp.id('e', 1), pg_temp.id('g', 1), 1, 1, 0, 5, t
from unnest(array[pg_temp.vn(-2, '08:00'), pg_temp.vn(-2, '08:05'), pg_temp.vn(-2, '08:10'), pg_temp.vn(-1, '08:00')]) t;
insert into dictation_attempts (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at)
values (pg_temp.id('s', 1), pg_temp.id('e', 1), pg_temp.id('g', 1), 'auto', 'a [b]', '["b"]', 1, 1, 5, pg_temp.vn(-1, '12:00'));

create temp table _want as select n, public.vocab_stats(pg_temp.id('s', n)) as stats, public.student_home_progress(pg_temp.id('s', n))->'streak' as streak
from generate_series(1, 2) n;
grant select on _want to authenticated;

-- true = the call was refused or returned nothing at all.
create function pg_temp.refused(call text) returns boolean as $f$
declare leaked integer;
begin
  execute format('select count(*) from (%s) r where r.v is not null', call) into leaked;
  return leaked = 0;
exception when insufficient_privilege then return true;
end $f$ language plpgsql;

\o /dev/null
select pg_temp.want(pg_temp.vn(0, '00:00') = ((now() at time zone 'Asia/Saigon')::date)::timestamp at time zone 'Asia/Saigon', 'mốc ngày theo giờ VN');
do $f$ begin
  insert into public.vocab_review_events (student_id, rating) values (pg_temp.id('s', 1), 5);
  perform pg_temp.want(false, 'rating = 5 bị chặn');
exception when check_violation then perform pg_temp.want(true, 'rating = 5 bị chặn'); end $f$;

set local role authenticated;

select pg_temp.want(not pg_temp.refused(format('select public.student_vocab_overview(%L) as v', pg_temp.id('s', 1))), 'admin gọi được student_vocab_overview') from pg_temp.act_as(1);
select pg_temp.want(not pg_temp.refused(format('select public.student_vocab_overview(%L) as v', pg_temp.id('s', 1))), 'giáo viên của lớp gọi được student_vocab_overview') from pg_temp.act_as(2);
select pg_temp.want(not pg_temp.refused(format('select public.student_vocab_overview(%L) as v', pg_temp.id('s', 4))), 'admin xem được student_vocab_overview trên hàng của giáo viên') from pg_temp.act_as(1);
select pg_temp.want(pg_temp.refused(format('select public.student_vocab_overview(%L) as v', pg_temp.id('s', 4))), 'giáo viên gọi student_vocab_overview trên hàng của chính mình → bị từ chối') from pg_temp.act_as(2);
select pg_temp.want(pg_temp.refused(format('select public.student_vocab_overview(%L) as v', gen_random_uuid())), 'student_vocab_overview học viên không tồn tại → bị từ chối') from pg_temp.act_as(2);
do $f$ declare n integer; begin
  foreach n in array array[3, 4, 5, 6, 7] loop
    perform pg_temp.act_as(n);
    perform pg_temp.want(pg_temp.refused(format('select public.student_vocab_overview(%L) as v', pg_temp.id('s', 1))), 'student_vocab_overview: người dùng ' || n || ' bị từ chối');
  end loop;
  perform pg_temp.act_as(5);
  perform pg_temp.want(pg_temp.refused(format('select public.student_vocab_overview(%L) as v', pg_temp.id('s', 3))), 'student_vocab_overview: giáo viên bị khoá không xem được lớp mình');
end $f$;

select pg_temp.want(not pg_temp.refused(format('select public.student_activity_calendar(%L) as v', pg_temp.id('s', 1))), 'admin gọi được student_activity_calendar') from pg_temp.act_as(1);
select pg_temp.want(not pg_temp.refused(format('select public.student_activity_calendar(%L) as v', pg_temp.id('s', 1))), 'giáo viên của lớp gọi được student_activity_calendar') from pg_temp.act_as(2);
select pg_temp.want(not pg_temp.refused(format('select public.student_activity_calendar(%L) as v', pg_temp.id('s', 4))), 'admin xem được student_activity_calendar trên hàng của giáo viên') from pg_temp.act_as(1);
select pg_temp.want(pg_temp.refused(format('select public.student_activity_calendar(%L) as v', pg_temp.id('s', 4))), 'giáo viên gọi student_activity_calendar trên hàng của chính mình → bị từ chối') from pg_temp.act_as(2);
select pg_temp.want(pg_temp.refused(format('select public.student_activity_calendar(%L) as v', gen_random_uuid())), 'student_activity_calendar học viên không tồn tại → bị từ chối') from pg_temp.act_as(2);
do $f$ declare n integer; begin
  foreach n in array array[3, 4, 5, 6, 7] loop
    perform pg_temp.act_as(n);
    perform pg_temp.want(pg_temp.refused(format('select public.student_activity_calendar(%L) as v', pg_temp.id('s', 1))), 'student_activity_calendar: người dùng ' || n || ' bị từ chối');
  end loop;
  perform pg_temp.act_as(5);
  perform pg_temp.want(pg_temp.refused(format('select public.student_activity_calendar(%L) as v', pg_temp.id('s', 3))), 'student_activity_calendar: giáo viên bị khoá không xem được lớp mình');
end $f$;

select pg_temp.act_as(2);
create temp table _v as select n, public.student_vocab_overview(pg_temp.id('s', n)) as v, public.student_activity_calendar(pg_temp.id('s', n)) as c from generate_series(1, 2) n;

select pg_temp.want((v->'total', v->'due', v->'learning', v->'remembered') = (stats->'total', stats->'due', stats->'learning', stats->'remembered'),
                    'em ' || n || ': bốn con số khớp vocab_stats') from _v join _want using (n);
select pg_temp.want((v->>'total')::int = 6 and (v->>'due')::int = 2, 'em 1: 6 từ, 2 từ đến hạn') from _v where n = 1;
select pg_temp.want((select array_agg((d->>'count')::int order by o) from jsonb_array_elements(v->'due_days') with ordinality x(d, o)) = '{3,1,0,0,0,0,1}',
                    'đến hạn 7 ngày: quá hạn dồn vào hôm nay, nửa đêm VN chia đúng ngày, bỏ ngày thứ 8') from _v where n = 1;
select pg_temp.want(v->'due_days'->0->>'day' = (now() at time zone 'Asia/Saigon')::date::text, 'ngày đầu là hôm nay giờ VN') from _v where n = 1;
select pg_temp.want(v->'ratings' = '[1, 0, 2, 0]', 'đếm theo mức chấm, bỏ lần chấm cũ không có mức') from _v where n = 1;
select pg_temp.want(v->'ratings' = '[0, 0, 0, 1]', 'mức chấm không lẫn giữa hai em') from _v where n = 2;
select pg_temp.want(bool_and(position('tumat' in v::text) = 0 and position('nghiamat' in v::text) = 0), 'không trả chữ hay nghĩa của từ') from _v;

select pg_temp.want(jsonb_array_length(c->'days') = 84 and c->'days'->83->>'day' = (now() at time zone 'Asia/Saigon')::date::text, 'lịch đủ 84 ngày, cuối cùng là hôm nay') from _v where n = 1;
select pg_temp.want(c->'days'->82 @> '{"exam": 2, "study": 1, "dictation": 1, "vocab": 1}', 'hôm qua: 2 thi thử, 1 luyện tập, 1 nghe, ôn từ tính 1') from _v where n = 1;
select pg_temp.want(c->'days'->81 @> '{"exam": 0, "study": 1, "dictation": 0, "vocab": 1}', 'hôm kia: kiểm tra 3 nhóm cùng phiên = 1 việc') from _v where n = 1;
select pg_temp.want((c->'days'->0->>'exam')::int = 1, '00:00 của ngày đầu được tính, 1 giây trước đó thì không') from _v where n = 1;
select pg_temp.want((select sum((d->>'exam')::int) from jsonb_array_elements(c->'days') d) = 3, 'bỏ lượt đang dở và lượt ngoài 84 ngày') from _v where n = 1;
select pg_temp.want(c->'streak' = streak, 'em ' || n || ': chuỗi ngày khớp trang chủ học viên') from _v join _want using (n);
select pg_temp.want((c->'streak'->>'current')::int = 2, 'chuỗi hiện tại = 2 ngày') from _v where n = 1;

reset role;
set local role anon;
select pg_temp.want(pg_temp.refused(format('select public.student_vocab_overview(%L) as v', pg_temp.id('s', 1))), 'anon không gọi được student_vocab_overview');
select pg_temp.want(pg_temp.refused(format('select public.student_activity_calendar(%L) as v', pg_temp.id('s', 1))), 'anon không gọi được student_activity_calendar');
reset role;
\o

do $$
declare r record; failed integer := 0;
begin
  for r in select * from _r loop
    if r.passed then raise notice 'PASS  %', r.label; else raise notice 'FAIL  %', r.label; failed := failed + 1; end if;
  end loop;
  if failed > 0 then raise exception '% kỳ vọng sai', failed; end if;
  raise notice 'Tất cả % kỳ vọng đúng', (select count(*) from _r);
end $$;

rollback;
