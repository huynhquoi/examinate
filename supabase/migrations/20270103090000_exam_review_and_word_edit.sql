-- Hidden-on-import flag for exams. Copied from 20260731160000; only the insert into exams changed.
create or replace function import_exam(payload jsonb)
returns uuid
language plpgsql
security invoker  -- chạy bằng quyền người gọi (service_role). KHÔNG cần definer.
as $$
declare
  v_exam_id     uuid := coalesce((payload ->> 'exam_id')::uuid, gen_random_uuid());
  v_created_by  uuid := (payload ->> 'created_by')::uuid;
  v_dur_listen  integer := (payload ->> 'duration_listening')::integer;
  v_dur_read    integer := (payload ->> 'duration_reading')::integer;
  v_group_ids   jsonb := '{}'::jsonb;  -- group_key → uuid
  v_group       jsonb;
  v_question    jsonb;
  v_new_id      uuid;
  v_key         text;
  v_want_groups integer;
  v_want_qs     integer;
  v_got         integer;
begin
  if v_created_by is null then
    raise exception 'payload is missing created_by (teacher uuid)';
  end if;

  -- ── Payload phải có hình dạng đúng TRƯỚC khi ghi dòng nào ─────────────────
  if jsonb_typeof(payload -> 'groups') is distinct from 'array' then
    raise exception 'payload.groups must be an array, got %',
      coalesce(jsonb_typeof(payload -> 'groups'), 'null');
  end if;
  if jsonb_typeof(payload -> 'questions') is distinct from 'array' then
    raise exception 'payload.questions must be an array, got %',
      coalesce(jsonb_typeof(payload -> 'questions'), 'null');
  end if;

  v_want_groups := jsonb_array_length(payload -> 'groups');
  v_want_qs     := jsonb_array_length(payload -> 'questions');

  if v_want_groups = 0 then
    raise exception 'payload.groups is empty - refusing to create an exam with no groups';
  end if;
  if v_want_qs = 0 then
    raise exception 'payload.questions is empty - refusing to create an exam with no questions';
  end if;

  if v_dur_listen is null or v_dur_read is null then
    raise exception 'payload is missing duration_listening or duration_reading';
  end if;
  -- Bao rộng có chủ đích: 60s..4h. Xem ghi chú M5 ở đầu file.
  if v_dur_listen not between 60 and 14400 or v_dur_read not between 60 and 14400 then
    raise exception 'duration out of range: listening=%, reading=% (expected 60..14400 seconds)',
      v_dur_listen, v_dur_read;
  end if;

  insert into exams (id, title, created_by, duration_listening, duration_reading, is_disabled)
  values (v_exam_id, payload ->> 'title', v_created_by, v_dur_listen, v_dur_read,
          coalesce((payload ->> 'is_disabled')::boolean, false));

  -- Groups: giữ map group_key → uuid để nối câu hỏi ở vòng sau.
  for v_group in select * from jsonb_array_elements(payload -> 'groups') loop
    v_key := v_group ->> 'group_key';
    if v_key is null or v_key = '' then
      raise exception 'a group row has an empty group_key';
    end if;
    -- M6: trùng key thì DỪNG, không ghi đè. Ghi đè là gắn câu sai group trong im lặng.
    if v_group_ids ? v_key then
      raise exception 'duplicate group_key "%" in payload', v_key;
    end if;

    -- Audio nằm ở ĐÂY từ migration `20260731160000`: một file mỗi group Listening,
    -- không còn bảng audio-theo-part. CHECK của bảng cưỡng chế "có url thì phải có
    -- duration" và "chỉ Part 1-4 mới được có audio".
    insert into question_groups (
      exam_id, part, order_index, image_url, passages, transcript,
      audio_url, audio_duration_seconds
    )
    values (
      v_exam_id,
      (v_group ->> 'part')::smallint,
      (v_group ->> 'order_index')::integer,
      v_group ->> 'image_url',
      coalesce(v_group -> 'passages', '[]'::jsonb),
      v_group ->> 'transcript',
      v_group ->> 'audio_url',
      (v_group ->> 'audio_duration_seconds')::integer
    )
    returning id into v_new_id;

    v_group_ids := jsonb_set(v_group_ids, array[v_key], to_jsonb(v_new_id));
  end loop;

  for v_question in select * from jsonb_array_elements(payload -> 'questions') loop
    if not v_group_ids ? (v_question ->> 'group_key') then
      raise exception 'question % references group_key "%" that is not in the payload',
        v_question ->> 'question_no', v_question ->> 'group_key';
    end if;

    insert into questions (
      group_id, exam_id, part, question_no, question_text,
      option_a, option_b, option_c, option_d, correct_answer, explanation
    ) values (
      (v_group_ids ->> (v_question ->> 'group_key'))::uuid,
      v_exam_id,
      (v_question ->> 'part')::smallint,
      (v_question ->> 'question_no')::smallint,
      v_question ->> 'question_text',
      v_question ->> 'option_a',
      v_question ->> 'option_b',
      v_question ->> 'option_c',
      v_question ->> 'option_d',
      v_question ->> 'correct_answer',
      v_question ->> 'explanation'
    );
  end loop;

  -- ── M4: đếm lại thứ đã ghi ────────────────────────────────────────────────
  --
  -- Không phải nghi Postgres đếm sai — mà vì `jsonb_array_elements` trên giá trị
  -- không-phải-array bỏ qua trong im lặng, và một `continue` thêm vào vòng lặp ở
  -- phiên sau cũng vậy. Assert ở đây làm "ghi thiếu" thành rollback, không thành
  -- một đề trông như thật.
  select count(*) into v_got from question_groups where exam_id = v_exam_id;
  if v_got <> v_want_groups then
    raise exception 'wrote % groups but payload had %', v_got, v_want_groups;
  end if;

  select count(*) into v_got from questions where exam_id = v_exam_id;
  if v_got <> v_want_qs then
    raise exception 'wrote % questions but payload had %', v_got, v_want_qs;
  end if;

  return v_exam_id;
end;
$$;

revoke all on function import_exam(jsonb) from public, anon, authenticated;
grant execute on function import_exam(jsonb) to service_role;

-- Counts only: explanations and transcripts never leave the database through this function.
create function public.admin_exam_review_status()
returns table (exam_id uuid, missing_explanations integer, missing_transcripts integer)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, q.missing, g.missing
    from public.exams e
   cross join lateral (
     select count(*)::integer as missing
       from public.questions qq
       join public.question_groups qg on qg.id = qq.group_id
      where qg.exam_id = e.id and coalesce(qq.explanation, '') !~ '\S') q
   cross join lateral (
     select count(*)::integer as missing
       from public.question_groups qg
      where qg.exam_id = e.id and qg.part between 1 and 4 and coalesce(qg.transcript, '') !~ '\S') g
   where public.is_admin()
     and e.created_by = (select auth.uid())
     and q.missing + g.missing > 0;
$$;

revoke all on function public.admin_exam_review_status() from public, anon, authenticated, service_role;
grant execute on function public.admin_exam_review_status() to authenticated;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'counts', jsonb_build_object(
      'exams', (select count(*) from public.exams e where e.created_by = (select auth.uid())),
      'hiddenExams', (
        select count(*) from public.exams e where e.created_by = (select auth.uid()) and e.is_disabled),
      'students', (select count(*) from public.admin_people() a where a.role = 'student' and not a.is_orphan),
      'classes', (select count(*) from public.classes),
      'submissions7d', (
        select count(*)
          from public.practice_attempts pa
          join public.students s on s.id = pa.student_id
         where pa.submitted_at >= now() - interval '7 days'
           and not public.is_staff_student(s.user_id))
    ),
    'todo', (
      select jsonb_build_object(
        'studentsNoClass', count(*) filter (where a.role = 'student' and not a.is_orphan and a.class_id is null),
        'studentsNoAccount', count(*) filter (where not a.has_account),
        'orphanAccounts', count(*) filter (where a.is_orphan),
        'examsToReview', (select count(*) from public.admin_exam_review_status()))
        from public.admin_people() a
    ),
    'recent', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', r.id, 'kind', r.kind, 'studentId', r.student_id, 'studentName', r.full_name,
               'examTitle', r.title, 'correct', r.correct, 'total', r.total, 'score', r.score,
               'submittedAt', r.submitted_at) order by r.submitted_at desc, r.id), '[]'::jsonb)
        from (
          select x.*, s.full_name, e.title
            from (
              select pa.id, pa.scope as kind, pa.student_id, pa.exam_id, pa.raw_correct as correct,
                     pa.raw_total as total, pa.total_score::integer as score, pa.submitted_at
                from public.practice_attempts pa
               where pa.submitted_at is not null
              union all
              select da.id, 'dictation', da.student_id, da.exam_id, da.correct_count, da.blanks_total, null,
                     da.submitted_at
                from public.dictation_attempts da
            ) x
            join public.students s on s.id = x.student_id
            join public.exams e on e.id = x.exam_id
           where not public.is_staff_student(s.user_id)
           order by x.submitted_at desc, x.id
           limit 10
        ) r
    )
  );
end
$$;

-- Set when an admin edits a word by hand; cleared when an import overwrites that word.
alter table public.vocab_book_words add column edited_at timestamptz;

create or replace function public.vocab_book_payload(p_words jsonb)
returns setof public.vocab_book_words
language sql
stable
set search_path = ''
as $$
  select null::uuid, null::uuid, e.ord::integer, btrim(x.word), lower(btrim(x.word)),
         nullif(btrim(x.pos), ''), nullif(btrim(x.level), ''),
         nullif(btrim(x.ipa_us), ''), nullif(btrim(x.ipa_uk), ''), btrim(x.meaning),
         nullif(btrim(x.example), ''), nullif(btrim(x.example_vi), ''),
         nullif(btrim(x.collocations), ''), nullif(btrim(x.synonyms), ''),
         nullif(btrim(x.antonyms), ''), nullif(btrim(x.family), ''), nullif(btrim(x.tip), ''),
         x.tests_count, nullif(btrim(x.tests), ''), x.part, x.question_no,
         null::timestamptz
    from jsonb_array_elements(p_words) with ordinality as e(item, ord)
   cross join lateral jsonb_to_record(e.item) as x(
     word text, pos text, level text, ipa_us text, ipa_uk text, meaning text, example text,
     example_vi text, collocations text, synonyms text, antonyms text, family text, tip text,
     tests_count integer, tests text, part smallint, question_no smallint);
$$;

create or replace function public.vocab_book_diff(p_name text, p_words jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with book as (
    select b.id, b.updated_at, b.word_count from public.vocab_books b where lower(btrim(b.name)) = lower(btrim(p_name))
  ), compared as (
    select case when o.id is null then 'added'
                when n.word_key is null then 'removed'
                when public.vocab_book_word_changed(o, n) then 'changed'
                else 'unchanged' end as kind,
           coalesce(n.word, o.word) as word,
           coalesce(n.position, o.position) as ord,
           o.edited_at is not null as edited
      from public.vocab_book_payload(p_words) n
      full join (select w.* from public.vocab_book_words w join book on book.id = w.book_id) o
        on o.word_key = n.word_key
  ), ranked as (
    select kind, word, ord, row_number() over (partition by kind order by ord) as rn from compared
  ), overwritten as (
    select word, ord, row_number() over (order by ord) as rn
      from compared where edited and kind in ('changed', 'removed')
  )
  select jsonb_build_object(
    'bookId', (select id from book),
    'bookUpdatedAt', (select updated_at from book),
    'currentCount', coalesce((select word_count from book), 0),
    'added', count(*) filter (where kind = 'added'),
    'changed', count(*) filter (where kind = 'changed'),
    'removed', count(*) filter (where kind = 'removed'),
    'unchanged', count(*) filter (where kind = 'unchanged'),
    'samples', jsonb_build_object(
      'added', coalesce(jsonb_agg(word order by ord) filter (where kind = 'added' and rn <= 20), '[]'),
      'changed', coalesce(jsonb_agg(word order by ord) filter (where kind = 'changed' and rn <= 20), '[]'),
      'removed', coalesce(jsonb_agg(word order by ord) filter (where kind = 'removed' and rn <= 20), '[]')),
    'editedOverwrites', (
      select jsonb_build_object(
        'count', count(*),
        'samples', coalesce(jsonb_agg(o.word order by o.ord) filter (where o.rn <= 20), '[]'))
        from overwritten o))
    from ranked;
$$;

-- A new parameter needs a new function; its default keeps three-argument callers working.
drop function public.vocab_book_apply(text, jsonb, uuid);

-- p_expected: the bookUpdatedAt the caller previewed, '' for no book yet, null to skip the check.
create function public.vocab_book_apply(p_name text, p_words jsonb, p_user_id uuid, p_expected text default null)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_diff jsonb;
  v_book uuid;
  v_written integer;
begin
  if nullif(btrim(p_name), '') is null or jsonb_typeof(p_words) is distinct from 'array'
     or jsonb_array_length(p_words) = 0 then
    raise exception 'BOOK_BAD_PAYLOAD: need a name and a non-empty words array' using errcode = '22023';
  end if;
  -- ON CONFLICT alone misses a duplicate when its first copy equals the stored row.
  if exists (select 1 from public.vocab_book_payload(p_words) n group by n.word_key having count(*) > 1) then
    raise exception 'BOOK_DUPLICATE_WORD: a word is listed twice' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('vocab_book:' || lower(btrim(p_name)), 0));

  v_diff := public.vocab_book_diff(p_name, p_words);
  if p_expected is distinct from coalesce(v_diff ->> 'bookUpdatedAt', '') and p_expected is not null
     and (v_diff ->> 'added')::integer + (v_diff ->> 'changed')::integer + (v_diff ->> 'removed')::integer > 0 then
    raise exception 'BOOK_STALE: the book changed after the preview' using errcode = 'P0001';
  end if;
  v_book := (v_diff ->> 'bookId')::uuid;
  if v_book is null then
    insert into public.vocab_books (name, created_by) values (btrim(p_name), p_user_id) returning id into v_book;
  end if;

  delete from public.vocab_book_words w
   where w.book_id = v_book
     and not exists (select 1 from public.vocab_book_payload(p_words) n where n.word_key = w.word_key);

  insert into public.vocab_book_words as w (
    book_id, position, word, pos, level, ipa_us, ipa_uk, meaning, example, example_vi, collocations,
    synonyms, antonyms, family, tip, tests_count, tests, part, question_no)
  select v_book, n.position, n.word, n.pos, n.level, n.ipa_us, n.ipa_uk, n.meaning, n.example, n.example_vi,
         n.collocations, n.synonyms, n.antonyms, n.family, n.tip, n.tests_count, n.tests, n.part, n.question_no
    from public.vocab_book_payload(p_words) n
  on conflict (book_id, word_key) do update
     set position = excluded.position, word = excluded.word, pos = excluded.pos, level = excluded.level,
         ipa_us = excluded.ipa_us, ipa_uk = excluded.ipa_uk, meaning = excluded.meaning,
         example = excluded.example, example_vi = excluded.example_vi, collocations = excluded.collocations,
         synonyms = excluded.synonyms, antonyms = excluded.antonyms, family = excluded.family,
         tip = excluded.tip, tests_count = excluded.tests_count, tests = excluded.tests,
         part = excluded.part, question_no = excluded.question_no,
         edited_at = case when public.vocab_book_word_changed(w, excluded) then null else w.edited_at end
   where w.position <> excluded.position or public.vocab_book_word_changed(w, excluded);
  get diagnostics v_written = row_count;

  update public.vocab_books b
     set word_count = jsonb_array_length(p_words), updated_at = clock_timestamp()
   where b.id = v_book
     and v_written + (v_diff ->> 'removed')::integer > 0;

  return v_diff || jsonb_build_object('bookId', v_book, 'created', v_diff ->> 'bookId' is null);
end;
$$;

create function public.vocab_book_words_page(
  p_book_id uuid, p_query text, p_part integer, p_level text, p_edited boolean, p_limit integer, p_offset integer)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with matched as (
    select w.* from public.vocab_book_words w
     where w.book_id = p_book_id
       and (nullif(btrim(p_query), '') is null
            or strpos(w.word_key, lower(btrim(p_query))) > 0
            or strpos(lower(w.meaning), lower(btrim(p_query))) > 0)
       and (p_part is null or w.part = p_part)
       and (p_level is null or w.level = p_level)
       and (not coalesce(p_edited, false) or w.edited_at is not null)
  ), page as (
    select * from matched order by position, id limit p_limit offset p_offset
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'words', coalesce((select jsonb_agg(to_jsonb(p) - 'book_id' - 'word_key' order by p.position, p.id) from page p), '[]'));
$$;

-- p_fields holds only the columns to change; a null value clears the column.
create function public.vocab_book_word_update(p_word_id uuid, p_fields jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_name text;
  v_old public.vocab_book_words;
  v_new public.vocab_book_words;
begin
  if jsonb_typeof(p_fields) is distinct from 'object' or p_fields = '{}'::jsonb
     or exists (select 1 from jsonb_object_keys(p_fields) k where k <> all (array[
       'pos', 'level', 'ipa_us', 'ipa_uk', 'meaning', 'example', 'example_vi', 'collocations', 'synonyms',
       'antonyms', 'family', 'tip', 'tests_count', 'tests', 'part', 'question_no'])) then
    raise exception 'BOOK_BAD_PAYLOAD: unknown or missing word fields' using errcode = '22023';
  end if;

  select b.name into v_name
    from public.vocab_book_words w join public.vocab_books b on b.id = w.book_id where w.id = p_word_id;
  if v_name is null then return null; end if;
  -- Same lock as vocab_book_apply: an edit must not land between its diff and its write.
  perform pg_advisory_xact_lock(hashtextextended('vocab_book:' || lower(btrim(v_name)), 0));

  select w.* into v_old from public.vocab_book_words w where w.id = p_word_id for update;
  if not found then return null; end if;
  v_new := jsonb_populate_record(v_old, p_fields);

  -- Saving an unchanged form must not flag the word as hand-edited.
  if public.vocab_book_word_changed(v_old, v_new) then
    update public.vocab_book_words w
       set pos = v_new.pos, level = v_new.level, ipa_us = v_new.ipa_us, ipa_uk = v_new.ipa_uk,
           meaning = v_new.meaning, example = v_new.example, example_vi = v_new.example_vi,
           collocations = v_new.collocations, synonyms = v_new.synonyms, antonyms = v_new.antonyms,
           family = v_new.family, tip = v_new.tip, tests_count = v_new.tests_count, tests = v_new.tests,
           part = v_new.part, question_no = v_new.question_no, edited_at = clock_timestamp()
     where w.id = p_word_id
    returning w.* into v_new;
    update public.vocab_books b set updated_at = clock_timestamp() where b.id = v_old.book_id;
  end if;
  return to_jsonb(v_new) - 'book_id' - 'word_key';
end;
$$;

revoke all on function
  public.vocab_book_apply(text, jsonb, uuid, text),
  public.vocab_book_words_page(uuid, text, integer, text, boolean, integer, integer),
  public.vocab_book_word_update(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.vocab_book_apply(text, jsonb, uuid, text),
  public.vocab_book_words_page(uuid, text, integer, text, boolean, integer, integer),
  public.vocab_book_word_update(uuid, jsonb)
  to service_role;
