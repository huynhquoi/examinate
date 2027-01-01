\set ON_ERROR_STOP on
\set QUIET on
begin;
set client_min_messages to notice;

create temp table _result (label text, passed boolean);

create or replace function pg_temp.expect_error(sql text, label text, expected_sqlstate text)
  returns void as $fn$
declare
  actual text;
  msg    text;
begin
  begin
    execute sql;
    insert into _result values (label || ' [KHÔNG lỗi — bất biến KHÔNG được cưỡng chế]', false);
  exception when others then
    actual := sqlstate;
    msg    := sqlerrm;
    if left(actual, length(expected_sqlstate)) = expected_sqlstate then
      insert into _result values (label, true);
    else
      insert into _result values (
        label || format(' [LỖI SAI LÝ DO: chờ %s, gặp %s — %s]', expected_sqlstate, actual, msg),
        false);
    end if;
  end;
end $fn$ language plpgsql;

create or replace function pg_temp.expect_ok(sql text, label text) returns void as $fn$
begin
  begin
    execute sql;
    insert into _result values (label, true);
  exception when others then
    insert into _result values (label || ' [' || sqlerrm || ']', false);
  end;
end $fn$ language plpgsql;

insert into auth.users
  (id, instance_id, aud, role, email, encrypted_password,
   email_confirmed_at, created_at, updated_at)
values
  ('11111111-1111-1111-1111-111111111111',
   '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-test@examinate.local', 'x',
   now(), now(), now());

insert into exams (id, title, created_by) values
  ('22222222-2222-2222-2222-222222222222', 'Đề test',  '11111111-1111-1111-1111-111111111111'),
  ('55555555-5555-5555-5555-555555555555', 'Đề khác', '11111111-1111-1111-1111-111111111111');

insert into question_groups (id, exam_id, part, order_index) values
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 5, 0),
  ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 2, 0);

insert into questions (group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer) values
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 5, 101,
   'a', 'b', 'c', 'd', 'A');

insert into students (id, full_name, created_by) values
  ('66666666-6666-6666-6666-666666666666', 'HS test', '11111111-1111-1111-1111-111111111111');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,101,'a','b','c','d','B')
$$, 'trùng số câu trong cùng đề', '23505');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',3,101,'a','b','c','d','B')
$$, 'question_no 101 gán vào part 3 (sai dải §3)', '23514');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_d, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,7,'D thừa','A')
$$, 'Part 2 có option_d', '23514');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,8,'D')
$$, 'Part 2 đáp án là D', '23514');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','55555555-5555-5555-5555-555555555555',5,102,'a','b','c','d','A')
$$, 'exam_id lệch group cha (composite FK)', '23503');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',6,131,'a','b','c','d','A')
$$, 'part lệch group cha (composite FK)', '23503');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,201,'a','b','c','d','A')
$$, 'question_no ngoài dải 1-200', '23514');

select pg_temp.expect_error($$
  insert into score_conversion (section, raw_correct, scaled)
  values ('listening', 100, 500)
$$, 'scaled vượt 495', '23514');

select pg_temp.expect_error($$
  insert into question_groups (exam_id, part, order_index, passages)
  values ('22222222-2222-2222-2222-222222222222', 7, 0, '"khong-phai-array"'::jsonb)
$$, 'passages không phải array', '23514');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,103,'a','b','c','D')
$$, 'Part 5 đáp án D nhưng option_d rỗng', '23514');

select pg_temp.expect_ok($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,7,'a','b','c','C')
$$, 'HỢP LỆ: Part 2, 3 options, đáp án C');

select pg_temp.expect_ok($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,104,'a','b','c','d','D')
$$, 'HỢP LỆ: Part 5 đủ 4 option, đáp án D');

select pg_temp.expect_ok($$
  insert into question_groups (id, exam_id, part, order_index)
  values ('77777777-7777-7777-7777-777777777777','22222222-2222-2222-2222-222222222222',1,0);
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('77777777-7777-7777-7777-777777777777','22222222-2222-2222-2222-222222222222',1,1,'D')
$$, 'HỢP LỆ: Part 1 không có option text, đáp án D (§3)');

create or replace function pg_temp.expect_true(cond boolean, label text) returns void as $fn$
begin
  insert into _result values (label, coalesce(cond, false));
end $fn$ language plpgsql;

select pg_temp.expect_true(
  to_regclass('public.exam_attempts') is null,
  'CHẾ ĐỘ THI: bảng exam_attempts đã bị drop, không còn tồn tại');
select pg_temp.expect_true(
  to_regclass('public.exam_links') is null,
  'CHẾ ĐỘ THI: bảng exam_links đã bị drop, không còn tồn tại');
select pg_temp.expect_true(
  to_regclass('public.attempt_answers') is null,
  'CHẾ ĐỘ THI: bảng attempt_answers đã bị drop, không còn tồn tại');
select pg_temp.expect_true(
  not exists (select 1 from cron.job where jobname = 'auto-grade-expired-attempts'),
  'CHẾ ĐỘ THI: không còn cron job auto-grade-expired-attempts');
select pg_temp.expect_true(
  (select is_disabled from exams where id = '22222222-2222-2222-2222-222222222222') = false,
  'is_disabled: mặc định false (đề mới hiện ngay, A2)');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'
  ),
  'GRANT: anon không có quyền nào trên schema public');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and table_name not in ('exams', 'students', 'classes', 'tags', 'exam_tags', 'profiles', 'teacher_question_notes',
                             'student_notes')
  ),
  'GRANT: authenticated chỉ chạm exams, students, classes, tags, exam_tags, profiles, teacher_question_notes, student_notes');

select pg_temp.expect_true(
  (select array_agg(privilege_type::text) from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated' and table_name = 'students')
    = array['SELECT'],
  'GRANT: authenticated chỉ SELECT được students, ghi qua manage-users');

select pg_temp.expect_true(
  (select array_agg(privilege_type::text) from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated' and table_name = 'profiles')
    = array['SELECT'],
  'GRANT: authenticated chỉ SELECT được profiles, không ghi');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and privilege_type = 'TRUNCATE'
      and grantee in ('anon', 'authenticated', 'service_role')
  ),
  'GRANT: không role Data API nào có TRUNCATE (RLS không cản được TRUNCATE)');

select pg_temp.expect_true(
  (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) = 0,
  'RLS: bật trên MỌI bảng trong public');

select pg_temp.expect_true(
  not exists (
    select 1 from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('questions', 'question_groups',
                        'score_conversion',
                        'practice_attempts', 'practice_answers', 'dictation_attempts',
                        'vocab_cards', 'vocab_decks', 'vocab_books', 'vocab_book_words',
                        'study_sessions', 'study_answers', 'study_checks', 'vocab_review_events',
                        'assignments', 'student_goals', 'notifications',
                        'class_schedule_slots', 'class_sessions',
                        'class_attendance',
                        'class_tuition_overrides', 'tuition_entries')
  ),
  'RLS: 22 bảng cấm không có policy nào (deny-all)');

select pg_temp.expect_true(
  not exists (
    select 1
    from pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace,
         aclexplode(d.defaclacl) a
    where n.nspname = 'public'
      and a.grantee::regrole::text in ('anon', 'authenticated', 'service_role')
      and d.defaclrole = 'postgres'::regrole
  ),
  'DEFAULT PRIVILEGES: bảng/sequence/function MỚI không tự được cấp quyền nào');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_usage_grants
    where object_schema = 'public'
      and grantee in ('anon', 'authenticated')
  ),
  'GRANT: anon/authenticated không có quyền trên sequence nào');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee in ('anon', 'authenticated')
      and routine_name not in ('practice_weak_questions', 'practice_exam_summary',
                                'practice_exam_weak_questions', 'practice_dashboard_overview',
                                'practice_top_wrong_questions', 'practice_history_page',
                                'practice_student_exams', 'dictation_history_page',
                                'app_role', 'is_admin', 'admin_list_students',
                                'can_view_student', 'class_progress', 'admin_list_users',
                                'admin_people_page', 'admin_people_list',
                                'admin_people_counts', 'admin_overview',
                                'admin_learning_activity',
                                'admin_exam_review_status', 'can_manage_class',
                                'class_list_stats', 'practice_stats_overview',
                                'practice_wrong_rate', 'practice_question_choices',
                                'assignment_options', 'assignment_create', 'assignment_set_due',
                                'assignment_delete', 'assignment_list', 'assignment_progress',
                                'student_profile_header', 'student_overview',
                                'student_question_labels', 'student_assignment_list',
                                'student_vocab_overview', 'student_activity_calendar',
                                'student_notes_list', 'class_overview', 'class_set_ended',
                                'student_goal_set', 'assignment_detail', 'assignment_create_many',
                                'notification_list', 'notification_unread_count',
                                'notification_mark_read', 'class_score_trend', 'class_part_matrix',
                                'class_student_part', 'class_question_wrong_students',
                                'class_set_dates', 'student_entry_score_set',
                                'learning_report_list', 'learning_report_create', 'learning_report_get',
                                'learning_report_save', 'learning_report_finalize',
                                'learning_report_delete_draft',
                                'class_schedule', 'class_schedule_preview', 'class_schedule_set',
                                'class_schedule_clear', 'class_session_move', 'class_session_cancel',
                                'class_session_add', 'class_sessions_calendar',
                                'class_attendance', 'class_attendance_save', 'class_attendance_clear',
                                'attendance_due',
                                'class_tuition_fee_set', 'tuition_override_set', 'tuition_entry_add',
                                'tuition_entry_void', 'class_tuition', 'class_tuition_entries',
                                'tuition_overview', 'tuition_monthly')
  ),
  'GRANT: authenticated chỉ EXECUTE được 78 hàm cho phép, không hàm nào khác');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public' and grantee = 'anon'
  ),
  'GRANT: anon không EXECUTE được function nào');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_history_page'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_history_page');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_student_exams'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_student_exams');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'dictation_history_page'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của dictation_history_page');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_weak_questions'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_weak_questions');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_exam_summary'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_exam_summary');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_exam_weak_questions'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_exam_weak_questions');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_dashboard_overview'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_dashboard_overview');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_top_wrong_questions'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_top_wrong_questions');

\set QUIET off
do $$
declare r record; n_fail int;
begin
  for r in select * from _result order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n_fail from _result where not passed;
  if n_fail > 0 then
    raise exception '% / % bất biến FAIL', n_fail, (select count(*) from _result);
  end if;
  raise notice '';
  raise notice '  ✓ %/% bất biến đúng', (select count(*) from _result), (select count(*) from _result);
end $$;

rollback;
