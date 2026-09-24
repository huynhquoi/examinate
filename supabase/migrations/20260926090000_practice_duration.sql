-- Cot duration_seconds cho practice_attempts + full test dem nguoc CUNG 7200s.
-- Phase 03 cua plans/260923-1557-chuyen-app-sang-luyen-tap/phase-03-thoi-luong-full-test-trang-ket-qua.md.
-- Xem brainstorm B1/B2 "Do thoi gian", B3 (../reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md).
--
-- ─── VI SAO KHONG CON RESET started_at KHI RESUME LUOT DO (Key Insight 1) ──────
--
-- Dap an luyen tap song trong React state THUAN, khong localStorage (CLAUDE.md
-- §7): F5 = lam lai tu dau tren CUNG hang dang do. `started_at` truoc day bi GHI
-- DE = now() moi lan resume (`practice_start_attempt` cu) — no khong con la moc
-- "mo lan dau" ma la "lan mo GAN NHAT". Them `duration_seconds` (client bao, server
-- KEP theo started_at + tran) doi hoi started_at la moc BAT BIEN: kep theo mot moc
-- doi lien tuc thi phep kep khong con nghia gi.
--
-- ─── THOI LUONG LAY TU DAU CLIENT, SERVER CHI KEP (Key Insight 1) ──────────────
--
-- Chi CLIENT biet phien HIEU LUC bat dau luc nao (F5 la lam lai tu dau, khong phai
-- mat lan mo dau tien) → client bao `durationSeconds` (mount man `doing` toi luc
-- nop), server KEP vao [0, min(now() - started_at, tran)], tran = 7200 (full) /
-- 10800 (part - khop CHECK self_timer_seconds). Phuong an them cot `last_opened_at`
-- de server tu do bi loai: hai cot cho MOT con so, va van tinh ca thoi gian cho tai
-- de vao "thoi gian lam bai".
--
-- ─── BACKFILL (Key Insight 2) ────────────────────────────────────────────────────
--
-- Voi luot DA nop, `started_at` HIEN TAI (bi ghi de moi lan resume o cach cu) CHINH
-- LA moc mo phien CUOI CUNG → `duration_seconds = submitted_at - started_at` (kep)
-- la dung cho du lieu cu, khong can suy doan gi them.
--
-- ─── TAI SAO DROP+CREATE grade_practice_attempt, KHONG CHI CREATE OR REPLACE ────
--
-- Them `p_duration_seconds` DEFAULT NULL o CUOI danh sach tham so la thay doi
-- tuong thich nguoc hop le (Postgres cho CREATE OR REPLACE them tham so co default
-- o cuoi). Van drop+create de dong bo cach migration truoc xu ly ham nay
-- (`20260924090000`) va de doan revoke/grant duoi khong mo ho ve chu ky dang duoc
-- cap quyen. Chu ky moi VAN goi duoc voi 2 tham so cu (Risk Assessment cua phase:
-- ban `practice-submit` cu goi trong luc cho deploy lai van khong vo).

alter table public.practice_attempts
  add column duration_seconds integer check (duration_seconds between 0 and 10800);

comment on column public.practice_attempts.duration_seconds is
  'Thoi gian lam bai HOC SINH BAO (mount man doing toi luc nop), server KEP theo '
  'started_at + tran cua scope. Chi de hien thi/thong ke, KHONG quyet dinh diem (CLAUDE.md §7).';

update public.practice_attempts
   set duration_seconds = least(greatest(extract(epoch from submitted_at - started_at)::int, 0), 10800)
 where submitted_at is not null;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_start_attempt: scope=full ghi CUNG self_timer_seconds=7200 (bo qua
-- p_self_timer client); nhanh DO UPDATE khong con dung started_at.
-- Chu ky KHONG doi (integer[] tu 20260806200000) nen create or replace la du.
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_start_attempt(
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
  v_timer integer;
  v_id    uuid;
begin
  select * into v_exam from public.exams where id = p_exam_id;

  if not found or v_exam.is_disabled then
    -- Gop "de khong ton tai" voi "GV da an" — khong cho nguoi do exam_id biet
    -- minh do dung huong.
    raise exception 'PRACTICE_CLOSED: exam not found or practice not enabled'
      using errcode = 'P0002';
  end if;

  if p_scope = 'full' then
    if p_parts is not null then
      raise exception 'BAD_SCOPE: scope full must not carry parts'
        using errcode = 'P0002';
    end if;
    v_parts := null;
    -- Full test: dem nguoc CUNG 7200s, hoc vien KHONG chon duoc (CLAUDE.md §3) —
    -- bo qua gia tri p_self_timer client gui, khong dung no lam gi ca.
    v_timer := 7200;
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

    v_timer := p_self_timer;
  else
    raise exception 'BAD_SCOPE: scope must be full or part'
      using errcode = 'P0002';
  end if;

  -- started_at KHONG con bi ghi de o nhanh DO UPDATE (khac ban cu) — giu nguyen
  -- gia tri INSERT lan dau, la moc BAT BIEN de `grade_practice_attempt` kep
  -- duration_seconds theo do (xem dau file).
  insert into public.practice_attempts
    (exam_id, student_id, scope, parts, self_timer_seconds)
  values
    (p_exam_id, p_student_id, p_scope, v_parts, v_timer)
  on conflict (student_id, exam_id, scope, coalesce(parts, array[]::integer[]))
    where submitted_at is null
  do update set self_timer_seconds = excluded.self_timer_seconds
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.practice_start_attempt(uuid, uuid, text, integer[], integer) is
  'Mo hoac resume mot luot luyen tap. scope=full ghi CUNG self_timer_seconds=7200 '
  '(bo qua p_self_timer client). Resume KHONG con reset started_at (phase 03).';

revoke all on function public.practice_start_attempt(uuid, uuid, text, integer[], integer)
  from public, anon, authenticated;
grant execute on function public.practice_start_attempt(uuid, uuid, text, integer[], integer)
  to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- grade_practice_attempt: them p_duration_seconds (KEP theo started_at + tran).
-- ════════════════════════════════════════════════════════════════════════════
drop function public.grade_practice_attempt(uuid, jsonb);

create function public.grade_practice_attempt(
  p_attempt_id uuid,
  p_answers jsonb,
  p_duration_seconds integer default null
)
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
  v_duration      integer;
  v_submitted_at  timestamptz;
begin
  select * into v_attempt
    from public.practice_attempts where id = p_attempt_id for update;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND: practice attempt % not found', p_attempt_id
      using errcode = 'P0002';
  end if;

  -- Idempotent: nop lai hoac cham lai deu tra ve dung so cu (KE CA duration_seconds),
  -- khong dong gi vao practice_answers, submitted_at KHONG doi.
  if v_attempt.submitted_at is not null then
    return jsonb_build_object(
      'rawCorrect', v_attempt.raw_correct,
      'rawTotal', v_attempt.raw_total,
      'scaledListening', v_attempt.scaled_listening,
      'scaledReading', v_attempt.scaled_reading,
      'totalScore', v_attempt.total_score,
      'submittedAt', v_attempt.submitted_at,
      'durationSeconds', v_attempt.duration_seconds
    );
  end if;

  -- Tap cau trong scope + hang rao chong ghi cheo: chi cau thuoc dung scope moi
  -- duoc ghi vao practice_answers, bat ke client gui gi them.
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

  -- raw_total = TOAN BO cau trong scope (khong phai so cau da tra loi).
  select count(*) into v_raw_total
    from public.questions
   where exam_id = v_attempt.exam_id
     and (v_attempt.scope = 'full' or part = any(v_attempt.parts));

  select count(*) filter (where pa.is_correct) into v_raw_correct
    from public.practice_answers pa
   where pa.attempt_id = p_attempt_id;

  if v_attempt.scope = 'full' then
    -- Dung nguon audio_url tren question_groups.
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
        -- NEVER #9 o tang du lieu: thieu dong thi RAISE, KHONG tra NULL.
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
    -- scope='part': mot hoac nhieu part le khong phai mot section, CHECK o DB
    -- cuong che (NEVER #9).
    v_scaled_l := null;
    v_scaled_r := null;
    v_total := null;
  end if;

  -- Kep duration_seconds: [0, thoi gian THAT da troi qua tu started_at, tran cua
  -- scope]. started_at la moc BAT BIEN (khong con bi resume ghi de, xem dau file)
  -- nen day la can tren TRUNG THUC de kep — hoc sinh bao am/qua lon deu bi cat.
  v_duration := least(
    greatest(coalesce(p_duration_seconds, 0), 0),
    floor(extract(epoch from now() - v_attempt.started_at))::int,
    case when v_attempt.scope = 'full' then 7200 else 10800 end
  );

  update public.practice_attempts set
    raw_correct      = v_raw_correct,
    raw_total        = v_raw_total,
    scaled_listening = v_scaled_l,
    scaled_reading   = v_scaled_r,
    total_score      = v_total,
    duration_seconds = v_duration,
    submitted_at     = coalesce(submitted_at, now())
  where id = p_attempt_id
  returning submitted_at into v_submitted_at;

  return jsonb_build_object(
    'rawCorrect', v_raw_correct,
    'rawTotal', v_raw_total,
    'scaledListening', v_scaled_l,
    'scaledReading', v_scaled_r,
    'totalScore', v_total,
    'submittedAt', v_submitted_at,
    'durationSeconds', v_duration
  );
end;
$$;

comment on function public.grade_practice_attempt(uuid, jsonb, integer) is
  'Cham mot luot luyen tap. Idempotent - da nop thi tra lai so cu (kem durationSeconds), '
  'khong cham lai. p_duration_seconds (tuy chon, mac dinh NULL) duoc KEP theo started_at + tran.';

revoke all on function public.grade_practice_attempt(uuid, jsonb, integer) from public, anon, authenticated;
grant execute on function public.grade_practice_attempt(uuid, jsonb, integer) to service_role;
