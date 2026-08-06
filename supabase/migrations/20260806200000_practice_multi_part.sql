-- Luyen tap: cho chon NHIEU part cung luc, tron tu do Nghe+Doc, trong MOT de.
-- `practice_attempts.part` (mot so) -> `parts` (mang so, sap + bo trung).
--
-- ─── VI SAO MANG, KHONG PHAI MOT BANG NOI (practice_attempt_parts) ─────────
--
-- Khong co gia tri nao can JOIN theo tung part rieng (khong FK, khong thuoc tinh
-- rieng cua tung part trong mot luot). Mang + CHECK chuan hoa (sap + bo trung) la
-- du de giu dung bat bien "mot lua chon = mot dang duy nhat", va tranh mot bang
-- phu chi de luu N so nguyen khong co gia tri quan he nao.
--
-- ─── PHANH VAN LA HINH DANG INDEX, KHONG DOI ─────────────────────────────────
--
-- `coalesce(parts, array[]::integer[])` thay `coalesce(part, 0)` — cung mot meo:
-- NULL khong conflict trong unique index nen can mot "gia tri thay the" hop le.
-- Mang rong la gia tri khong bao gio xuat hien tu scope='part' (CHECK cam mang
-- rong o do), giong 0 khong bao gio la mot part hop le.
--
-- ─── VI SAO PHAI `drop function` THAY VI CHI `create or replace` ───────────
--
-- Postgres KHONG cho doi kieu tham so / kieu tra ve bang CREATE OR REPLACE —
-- lam vay se either loi hoac tao mot ham CHONG TEN khac chu ky (overload), khong
-- thay the ham cu. `practice_start_attempt` doi tham so `integer` -> `integer[]`,
-- `practice_history` doi cot tra ve `part smallint` -> `parts integer[]`: ca hai
-- PHAI drop truoc. `grade_practice_attempt`/`practice_weak_questions` khong doi
-- chu ky nen van dung `create or replace` binh thuong.

-- ════════════════════════════════════════════════════════════════════════════
-- Helper: CHECK constraint KHONG cho subquery truc tiep trong menh de (SQLSTATE
-- 0A000) — ke ca `array(select distinct unnest(...))` chi tu tham chieu cot cua
-- chinh hang, khong cham bang nao. Tach ra ham `immutable` roi GOI ham do trong
-- CHECK — goi ham thi duoc, subquery inline thi khong.
-- ════════════════════════════════════════════════════════════════════════════
create function public.is_sorted_distinct_int_array(arr integer[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- `arr = (...)` so mang phan-tu-theo-phan-tu: mot cap NULL=NULL lam ca bieu
  -- thuc thanh NULL (unknown), va CHECK coi unknown la PASS — loai het NULL
  -- truoc bang tay, dung so sanh mang chi khi biet chac khong con NULL nao.
  select arr is not null
     and not exists (select 1 from unnest(arr) as v where v is null)
     and arr = (
       select coalesce(array_agg(distinct v order by v), array[]::integer[])
       from unnest(arr) as v
     );
$$;

comment on function public.is_sorted_distinct_int_array(integer[]) is
  'True neu mang khong NULL, khong phan tu NULL, da sap tang + khong phan tu trung. Dung cho CHECK (khong cho subquery inline).';

revoke all on function public.is_sorted_distinct_int_array(integer[]) from public, anon, authenticated;
grant execute on function public.is_sorted_distinct_int_array(integer[]) to service_role;

-- Cung mot ly do voi ham tren: `parts <@ array[1,2,3,4,5,6,7]` inline se OK ve
-- SQLSTATE 0A000 (khong phai subquery), nhung mot phan tu NULL trong `parts`
-- lam <@ tra ve NULL (unknown) thay vi false, va CHECK coi unknown la PASS.
-- Tach ham de kiem tung phan tu bang NOT EXISTS, loai NULL bang tay.
create function public.is_int_array_in_range(arr integer[], lo integer, hi integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select arr is not null
     and not exists (
       select 1 from unnest(arr) as v where v is null or v < lo or v > hi
     );
$$;

comment on function public.is_int_array_in_range(integer[], integer, integer) is
  'True neu mang khong NULL, khong phan tu NULL, va moi phan tu trong [lo, hi]. Dung cho CHECK (khong cho subquery inline).';

revoke all on function public.is_int_array_in_range(integer[], integer, integer) from public, anon, authenticated;
grant execute on function public.is_int_array_in_range(integer[], integer, integer) to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_attempts: part -> parts
-- ════════════════════════════════════════════════════════════════════════════
drop index practice_attempts_open_uniq;

-- Them cot MOI truoc, backfill tu cot cu, roi moi drop cot cu — khong lam
-- theo thu tu nguoc. Doi thu tu (drop `part` truoc, add `parts` sau) thi moi
-- hang scope='part' da co (tinh nang nay da chay production tu migration
-- truoc) roi vao `parts = NULL`, va CHECK `practice_parts_matches_scope` thi
-- ngay sau day se tu chan chinh du lieu that cua minh — migration ABORT tren
-- moi DB da co du lieu, chi khong lo vi db-reset local luon rong.
alter table practice_attempts
  add column parts integer[];

update practice_attempts set parts = array[part] where part is not null;

alter table practice_attempts
  drop constraint practice_part_matches_scope;

alter table practice_attempts
  drop column part;

alter table practice_attempts
  add constraint practice_parts_matches_scope check (
    (scope = 'part' and parts is not null and cardinality(parts) > 0)
    or (scope = 'full' and parts is null)
  ),
  -- Sap tang + khong trung: [3,6] va [6,3] phai ve CUNG mot dang truoc khi toi
  -- day, bang khong unique index duoi coi la hai lua chon khac nhau.
  add constraint practice_parts_normalized check (
    parts is null or public.is_sorted_distinct_int_array(parts)
  ),
  add constraint practice_parts_in_range check (
    parts is null or public.is_int_array_in_range(parts, 1, 7)
  );

comment on column practice_attempts.parts is
  'Cac part da chon khi scope=part, da sap + bo trung. NULL khi scope=full.';

create unique index practice_attempts_open_uniq
  on practice_attempts (student_id, exam_id, scope, coalesce(parts, array[]::integer[]))
  where submitted_at is null;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_start_attempt: p_part integer -> p_parts integer[]
-- ════════════════════════════════════════════════════════════════════════════
drop function public.practice_start_attempt(uuid, uuid, text, integer, integer);

create function public.practice_start_attempt(
  p_student_id uuid,
  p_exam_id    uuid,
  p_scope      text,
  p_parts      integer[],
  p_self_timer integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exam  public.exams%rowtype;
  v_parts integer[];
  v_id    uuid;
begin
  select * into v_exam from public.exams where id = p_exam_id;

  if not found or not v_exam.practice_enabled then
    raise exception 'PRACTICE_CLOSED: exam not found or practice not enabled'
      using errcode = 'P0002';
  end if;

  if p_scope = 'full' then
    if p_parts is not null then
      raise exception 'BAD_SCOPE: scope full must not carry parts'
        using errcode = 'P0002';
    end if;
    v_parts := null;
  elsif p_scope = 'part' then
    if p_parts is null or cardinality(p_parts) = 0 then
      raise exception 'BAD_SCOPE: scope part requires at least one part'
        using errcode = 'P0002';
    end if;

    -- Chuan hoa NGAY LUC NAY: hai lua chon lien nhau nhu [3,6] va [6,3] phai
    -- cham vao CUNG mot hang cua unique index, khong phai hai hang rac.
    select array_agg(distinct p order by p) into v_parts from unnest(p_parts) as p;

    if not (v_parts <@ array[1, 2, 3, 4, 5, 6, 7]) then
      raise exception 'BAD_SCOPE: part must be between 1 and 7'
        using errcode = 'P0002';
    end if;

    if exists (
      select 1 from unnest(v_parts) as up(part)
       where not exists (
         select 1 from public.questions
          where exam_id = p_exam_id and part = up.part
       )
    ) then
      raise exception 'PART_EMPTY: exam has no questions in one of the requested parts'
        using errcode = 'P0002';
    end if;
  else
    raise exception 'BAD_SCOPE: scope must be full or part'
      using errcode = 'P0002';
  end if;

  -- started_at = now() khi tai dung la bat buoc: giu moc cu thi thoi gian da
  -- lam tren trang GV noi doi (luot bo do tuan truoc hien thanh "lam 6 ngay").
  insert into public.practice_attempts
    (exam_id, student_id, scope, parts, self_timer_seconds)
  values
    (p_exam_id, p_student_id, p_scope, v_parts, p_self_timer)
  on conflict (student_id, exam_id, scope, coalesce(parts, array[]::integer[]))
    where submitted_at is null
  do update set started_at = now(),
                self_timer_seconds = excluded.self_timer_seconds
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.practice_start_attempt(uuid, uuid, text, integer[], integer) is
  'Mo hoac resume mot luot luyen tap (1+ part, tron Nghe+Doc tu do, hoac full test).';

revoke all on function public.practice_start_attempt(uuid, uuid, text, integer[], integer)
  from public, anon, authenticated;
grant execute on function public.practice_start_attempt(uuid, uuid, text, integer[], integer)
  to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- grade_practice_attempt: loc theo `parts` (mang) thay vi `part` (mot so)
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.grade_practice_attempt(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt       public.practice_attempts%rowtype;
  v_has_listening boolean;
  v_raw_correct   integer;
  v_raw_total     integer;
  v_raw_l         integer;
  v_raw_r         integer;
  v_scaled_l      smallint;
  v_scaled_r      smallint;
  v_total         smallint;
  v_submitted_at  timestamptz;
begin
  select * into v_attempt
    from public.practice_attempts where id = p_attempt_id for update;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND: practice attempt % not found', p_attempt_id
      using errcode = 'P0002';
  end if;

  if v_attempt.submitted_at is not null then
    return jsonb_build_object(
      'rawCorrect', v_attempt.raw_correct,
      'rawTotal', v_attempt.raw_total,
      'scaledListening', v_attempt.scaled_listening,
      'scaledReading', v_attempt.scaled_reading,
      'totalScore', v_attempt.total_score,
      'submittedAt', v_attempt.submitted_at
    );
  end if;

  -- Hang rao chong ghi cheo: `parts` co the tron Nghe+Doc tu do, nhung van CHI
  -- nhan dung nhung cau thuoc dung tap part da chon (hoac toan bo neu scope=full).
  insert into public.practice_answers (attempt_id, question_id, selected, is_correct)
  select
    p_attempt_id,
    q.id,
    j.value,
    j.value = q.correct_answer
  from jsonb_each_text(p_answers) j
  join public.questions q on q.id = j.key::uuid
  where q.exam_id = v_attempt.exam_id
    and (v_attempt.scope = 'full' or q.part = any(v_attempt.parts))
    and j.value in ('A', 'B', 'C', 'D')
  on conflict (attempt_id, question_id)
    do update set selected = excluded.selected, is_correct = excluded.is_correct;

  select count(*) into v_raw_total
    from public.questions
   where exam_id = v_attempt.exam_id
     and (v_attempt.scope = 'full' or part = any(v_attempt.parts));

  select count(*) filter (where pa.is_correct) into v_raw_correct
    from public.practice_answers pa
   where pa.attempt_id = p_attempt_id;

  if v_attempt.scope = 'full' then
    select exists (
      select 1 from public.question_groups
       where exam_id = v_attempt.exam_id and audio_url is not null
    ) into v_has_listening;

    select
      coalesce(count(*) filter (where q.question_no <= 100 and pa.is_correct), 0),
      coalesce(count(*) filter (where q.question_no >  100 and pa.is_correct), 0)
      into v_raw_l, v_raw_r
    from public.practice_answers pa
    join public.questions q on q.id = pa.question_id
    where pa.attempt_id = p_attempt_id;

    if v_has_listening then
      select scaled into v_scaled_l
        from public.score_conversion
       where section = 'listening' and raw_correct = v_raw_l;
      if not found then
        raise exception 'SCORE_TABLE_MISSING: score_conversion missing listening raw=%', v_raw_l
          using errcode = 'P0002';
      end if;
    end if;

    select scaled into v_scaled_r
      from public.score_conversion
     where section = 'reading' and raw_correct = v_raw_r;
    if not found then
      raise exception 'SCORE_TABLE_MISSING: score_conversion missing reading raw=%', v_raw_r
        using errcode = 'P0002';
    end if;

    v_total := case when v_has_listening then v_scaled_l + v_scaled_r end;
  else
    -- scope='part': 1+ part le khong phai mot section, CHECK o DB cuong che.
    v_scaled_l := null;
    v_scaled_r := null;
    v_total := null;
  end if;

  update public.practice_attempts set
    raw_correct      = v_raw_correct,
    raw_total        = v_raw_total,
    scaled_listening = v_scaled_l,
    scaled_reading   = v_scaled_r,
    total_score      = v_total,
    submitted_at     = coalesce(submitted_at, now())
  where id = p_attempt_id
  returning submitted_at into v_submitted_at;

  return jsonb_build_object(
    'rawCorrect', v_raw_correct,
    'rawTotal', v_raw_total,
    'scaledListening', v_scaled_l,
    'scaledReading', v_scaled_r,
    'totalScore', v_total,
    'submittedAt', v_submitted_at
  );
end;
$$;

comment on function public.grade_practice_attempt(uuid, jsonb) is
  'Cham mot luot luyen tap. Idempotent - da nop thi tra lai so cu, khong cham lai.';

revoke all on function public.grade_practice_attempt(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.grade_practice_attempt(uuid, jsonb) to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_history: cot tra ve `part smallint` -> `parts integer[]`
-- ════════════════════════════════════════════════════════════════════════════
drop function public.practice_history(uuid);

create function public.practice_history(p_student_id uuid)
returns table (
  attempt_id   uuid,
  exam_id      uuid,
  exam_title   text,
  scope        text,
  parts        integer[],
  started_at   timestamptz,
  submitted_at timestamptz,
  raw_correct  integer,
  raw_total    integer,
  total_score  smallint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owned boolean;
begin
  select exists (
    select 1 from public.students s
     where s.id = p_student_id and s.created_by = (select auth.uid())
  ) into v_owned;

  if not v_owned then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select pa.id, pa.exam_id, e.title, pa.scope, pa.parts,
         pa.started_at, pa.submitted_at, pa.raw_correct, pa.raw_total, pa.total_score
  from public.practice_attempts pa
  join public.exams e on e.id = pa.exam_id
  where pa.student_id = p_student_id
  order by pa.started_at desc;
end;
$$;

comment on function public.practice_history(uuid) is
  'Lich su luyen tap cua mot HS, cho GV so huu HS do. Khong tra dap an hay noi dung cau.';

revoke all on function public.practice_history(uuid) from public, anon;
grant execute on function public.practice_history(uuid) to authenticated;
