-- Che do Luyen tap: co `practice_enabled` + 3 bang doc lap + 5 ham plpgsql.
-- Phase 01. Xem plans/260805-2037-che-do-luyen-tap/phase-01-migration-practice-tables-and-rpc.md
--
-- ─── VÌ SAO BẢNG MỚI, KHÔNG PHẢI CỘT `mode` TRÊN `exam_attempts` ───────────
--
-- `exam_attempts` cõng clamp + grace 30s + `stall_credit_seconds` + cron auto-grade
-- + trigger `protect_submitted_attempt` (cấm xoá bài đã nộp ở MỌI role). Luyện tập
-- ngược lại hoàn toàn: làm lại vô hạn, mất giữa chừng thì làm phát khác. Một cột
-- `mode` nghĩa là if-else trong bốn chỗ khác nhau — bốn cơ hội để luyện tập rò
-- vào thi thật.
--
-- ─── `practice_enabled` ĐỘC LẬP với `is_published` ─────────────────────────
--
-- Không phải "và", không phải "hoặc". GV thường mở luyện tập cho đề CŨ đã hết chu
-- kỳ thi thật (is_published = false). Đòi is_published ở `practice_start_attempt`
-- là chặn đúng cái ca dùng chính.
--
-- ─── HAI ENDPOINT GHI MỞ CHO `anon`, PHANH LÀ HÌNH DẠNG INDEX ──────────────
--
--   · `practice_identity_tokens.student_id` UNIQUE + on conflict do update →
--     bảng chặn cứng ở cỡ roster (~30 hàng), gọi bao nhiêu lần cũng một hàng.
--   · `practice_attempts` partial unique trên lượt CHƯA NỘP → một hàng cho mỗi
--     (em, đề, scope, part) đang dở. `coalesce(part, 0)` bắt buộc: NULL không
--     conflict trong unique index nên `scope='full'` (part NULL) sẽ không bao
--     giờ bị chặn nếu để `part` trần.
--
-- ─── MỌI `raise` LÀ ASCII THUẦN ─────────────────────────────────────────────
--
-- PostgREST 14.15 không serialize được non-ASCII trong `raise exception` (mất
-- sạch code/message/hint, trả text/plain 500 — HANDOFF §2, đã đo). Định dạng
-- `TOKEN: mo ta ASCII`; Edge Function phase 02 dịch sang tiếng Việt.
--
-- ─── QUY TẮC KHỚP TÊN DÙNG CHUNG, NHƯNG KHÔNG SỬA `join_exam_link` ─────────
--
-- Tách helper `normalize_student_name`; `join_exam_link` giữ nguyên biểu thức
-- inline của nó. `practice-mode.sql` có assert đối chứng hai bên cho cùng kết quả.

-- ════════════════════════════════════════════════════════════════════════════
-- exams.practice_enabled
-- ════════════════════════════════════════════════════════════════════════════
alter table exams add column practice_enabled boolean not null default false;

comment on column exams.practice_enabled is
  'Cong tac bat luyen tap. DOC LAP voi is_published - GV mo luyen tap cho de da het chu ky thi that.';

-- ════════════════════════════════════════════════════════════════════════════
-- practice_identity_tokens — dinh danh nhe, tai dung cho MOI de
-- ════════════════════════════════════════════════════════════════════════════
create table practice_identity_tokens (
  token        uuid primary key default gen_random_uuid(),
  -- UNIQUE = cai phanh. Bang khong the lon hon roster.
  student_id   uuid not null unique references students (id) on delete cascade,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

comment on table practice_identity_tokens is
  'Dinh danh nhe cho luyen tap: doi ten khop roster lay token dung lai cho MOI de.';

-- ════════════════════════════════════════════════════════════════════════════
-- practice_attempts — lam lai vo han, khong deadline server, khong clamp
-- ════════════════════════════════════════════════════════════════════════════
create table practice_attempts (
  id                 uuid primary key default gen_random_uuid(),
  -- restrict: xoa de con luot luyen tap la khong chap nhan (cung ly do exam_attempts).
  exam_id            uuid not null references exams (id) on delete restrict,
  -- cascade: lich su luyen tap cua em da roi lop khong co gia tri giu lai.
  student_id         uuid not null references students (id) on delete cascade,
  scope              text not null check (scope in ('full', 'part')),
  part               integer check (part between 1 and 7),
  -- HS tu chon; null = khong gioi han. KHONG cuong che o server.
  self_timer_seconds integer check (self_timer_seconds between 60 and 10800),
  started_at         timestamptz not null default now(),
  submitted_at       timestamptz,
  raw_correct        integer,
  raw_total          integer,
  -- CHI scope='full'. Xem CHECK duoi.
  scaled_listening   smallint,
  scaled_reading     smallint,
  total_score        smallint,
  created_at         timestamptz not null default now(),

  constraint practice_part_matches_scope check (
    (scope = 'part' and part is not null) or (scope = 'full' and part is null)
  ),
  -- NEVER #9 o tang du lieu: mot part le khong co diem quy doi.
  constraint practice_scaled_only_for_full check (
    scope = 'full'
    or (scaled_listening is null and scaled_reading is null and total_score is null)
  )
);

comment on table practice_attempts is
  'Mot luot luyen tap: lam lai vo han, khong deadline server, khong clamp, khong cron.';

-- Phanh thu hai: MOT luot chua nop cho moi (em, de, scope, part).
-- `coalesce(part, 0)` vi NULL khong conflict trong unique index.
create unique index practice_attempts_open_uniq
  on practice_attempts (student_id, exam_id, scope, coalesce(part, 0))
  where submitted_at is null;

create index practice_attempts_student_idx
  on practice_attempts (student_id, started_at desc);

-- ════════════════════════════════════════════════════════════════════════════
-- practice_answers
-- ════════════════════════════════════════════════════════════════════════════
create table practice_answers (
  attempt_id  uuid not null references practice_attempts (id) on delete cascade,
  question_id uuid not null references questions (id) on delete restrict,
  selected    text    not null check (selected in ('A', 'B', 'C', 'D')),
  -- NOT NULL, khac attempt_answers: luyen tap khong co clamp nen NULL o day
  -- khong ma hoa gi ca, chi la mot trang thai khong ai giai thich duoc.
  is_correct  boolean not null,
  primary key (attempt_id, question_id)
);

comment on table practice_answers is
  'Dap an cua mot luot luyen tap. is_correct NOT NULL vi luyen tap khong co clamp.';

-- ════════════════════════════════════════════════════════════════════════════
-- RLS + GRANT — deny-all cho anon VA authenticated, cung posture `questions`.
-- Trang GV di qua RPC security definer (practice_history/practice_weak_questions),
-- khong qua PostgREST.
-- ════════════════════════════════════════════════════════════════════════════
alter table practice_identity_tokens enable row level security;
alter table practice_attempts        enable row level security;
alter table practice_answers         enable row level security;
-- KHONG policy nao o ca ba bang.

-- Khong TRUNCATE cho role nao (RLS khong ap dung cho TRUNCATE).
grant select, insert, update, delete on practice_identity_tokens to service_role;
grant select, insert, update, delete on practice_attempts        to service_role;
grant select, insert, update, delete on practice_answers         to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- normalize_student_name(text) -> text
--
-- Ha chu thuong + gop khoang trang. KHONG unaccent: "Hoa" khop "Hoa" la ghep sai
-- nguoi, va do la loi te nhat he thong nay tao ra duoc. Cung bieu thuc voi
-- `join_exam_link` (khong sua ham do — xem header).
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.normalize_student_name(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(btrim(p), '\s+', ' ', 'g'));
$$;

comment on function public.normalize_student_name(text) is
  'Chuan hoa ten de khop roster: ha chu thuong + gop khoang trang. KHONG unaccent.';

revoke all on function public.normalize_student_name(text) from public, anon, authenticated;
grant execute on function public.normalize_student_name(text) to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_identify(text) -> { token, studentId, fullName }
--
-- KHONG loc theo created_by: mot giao vien (CLAUDE.md §1). Trung ten thi buoc 3
-- (NAME_AMBIGUOUS) chan, khong doan.
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_identify(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm    text;
  v_ids     uuid[];
  v_student public.students%rowtype;
  v_token   uuid;
begin
  v_norm := public.normalize_student_name(p_name);

  if v_norm = '' then
    raise exception 'NAME_NOT_IN_ROSTER: name is empty after normalisation'
      using errcode = 'P0002';
  end if;

  -- array_agg chu KHONG select ... into: `into` gap nhieu dong thi lay dong dau
  -- va KHONG bao loi — ghep sai nguoi la loi te nhat he thong nay tao ra duoc.
  select array_agg(s.id) into v_ids
    from public.students s
   where public.normalize_student_name(s.full_name) = v_norm;

  if v_ids is null then
    raise exception 'NAME_NOT_IN_ROSTER: no student in roster matches this name'
      using errcode = 'P0002';
  end if;

  if array_length(v_ids, 1) > 1 then
    -- KHONG neu ten nao khac — tin nhan khong duoc liet ke roster.
    raise exception 'NAME_AMBIGUOUS: % students share this normalised name',
      array_length(v_ids, 1)
      using errcode = 'P0002';
  end if;

  select * into v_student from public.students where id = v_ids[1];

  insert into public.practice_identity_tokens (student_id)
  values (v_student.id)
  on conflict (student_id) do update set last_seen_at = now()
  returning token into v_token;

  return jsonb_build_object(
    'token', v_token,
    'studentId', v_student.id,
    'fullName', v_student.full_name
  );
end;
$$;

comment on function public.practice_identify(text) is
  'Doi ten khop roster thanh token luyen tap. Trung ten -> loi, khong ghep bua.';

revoke all on function public.practice_identify(text) from public, anon, authenticated;
grant execute on function public.practice_identify(text) to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_start_attempt(student, exam, scope, part, self_timer) -> uuid
--
-- Kiem practice_enabled O DAY, khong o Edge Function — kiem hai noi la hai noi se
-- lech (cung ly do bien ban join_exam_link). on conflict tren partial index la ly
-- do ham nay phai la RPC: supabase-js .upsert() khong dien dat duoc conflict
-- target tren partial index co expression.
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_start_attempt(
  p_student_id uuid,
  p_exam_id    uuid,
  p_scope      text,
  p_part       integer,
  p_self_timer integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exam public.exams%rowtype;
  v_id   uuid;
begin
  select * into v_exam from public.exams where id = p_exam_id;

  if not found or not v_exam.practice_enabled then
    -- Gop "de khong ton tai" voi "chua bat luyen tap" — khong cho nguoi do
    -- exam_id biet minh do dung huong.
    raise exception 'PRACTICE_CLOSED: exam not found or practice not enabled'
      using errcode = 'P0002';
  end if;

  if p_scope = 'full' then
    if p_part is not null then
      raise exception 'BAD_SCOPE: scope full must not carry a part'
        using errcode = 'P0002';
    end if;
  elsif p_scope = 'part' then
    if p_part is null or p_part < 1 or p_part > 7 then
      raise exception 'BAD_SCOPE: scope part requires part between 1 and 7'
        using errcode = 'P0002';
    end if;
    if not exists (
      select 1 from public.questions
       where exam_id = p_exam_id and part = p_part
    ) then
      raise exception 'PART_EMPTY: exam has no questions in this part'
        using errcode = 'P0002';
    end if;
  else
    raise exception 'BAD_SCOPE: scope must be full or part'
      using errcode = 'P0002';
  end if;

  -- started_at = now() khi tai dung la bat buoc: giu moc cu thi thoi gian da
  -- lam tren trang GV noi doi (luot bo do tuan truoc hien thanh "lam 6 ngay").
  insert into public.practice_attempts
    (exam_id, student_id, scope, part, self_timer_seconds)
  values
    (p_exam_id, p_student_id, p_scope, p_part, p_self_timer)
  on conflict (student_id, exam_id, scope, coalesce(part, 0))
    where submitted_at is null
  do update set started_at = now(),
                self_timer_seconds = excluded.self_timer_seconds
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.practice_start_attempt(uuid, uuid, text, integer, integer) is
  'Mo hoac resume mot luot luyen tap. on conflict tren luot CHUA NOP giu bang khoi phinh hang rac.';

revoke all on function public.practice_start_attempt(uuid, uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.practice_start_attempt(uuid, uuid, text, integer, integer)
  to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- grade_practice_attempt(attempt, answers jsonb) -> jsonb
--
-- Idempotent: da nop thi tra lai so cu, KHONG cham lai, KHONG dong lai
-- practice_answers. Loc theo scope O TRONG ham (hang rao chong ghi cheo): client
-- gui ca 200 cau trong khi luot nay la Part 5 thi 170 cau kia bi bo, raw_total
-- khong the phong dai.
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

  -- Idempotent: nop lai hoac cham lai deu tra ve dung so cu, khong dong gi vao
  -- practice_answers, submitted_at KHONG doi.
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
    and (v_attempt.scope = 'full' or q.part = v_attempt.part)
    and j.value in ('A', 'B', 'C', 'D')
  on conflict (attempt_id, question_id)
    do update set selected = excluded.selected, is_correct = excluded.is_correct;

  -- raw_total = TOAN BO cau trong scope (khong phai so cau da tra loi).
  select count(*) into v_raw_total
    from public.questions
   where exam_id = v_attempt.exam_id
     and (v_attempt.scope = 'full' or part = v_attempt.part);

  select count(*) filter (where pa.is_correct) into v_raw_correct
    from public.practice_answers pa
   where pa.attempt_id = p_attempt_id;

  if v_attempt.scope = 'full' then
    -- Dung nguon audio_url tren question_groups (KHONG phai exam_audio_parts da
    -- bi drop o migration 20260731160000).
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
        -- NEVER #9 khong chi voi x5: thieu dong thi RAISE, KHONG tra NULL.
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
    -- scope='part': mot part le khong phai mot section, CHECK o DB cuong che.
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
-- practice_history(student) -> table(...) — cho trang GV
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_history(p_student_id uuid)
returns table (
  attempt_id   uuid,
  exam_id      uuid,
  exam_title   text,
  scope        text,
  part         smallint,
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
  -- Quyen so huu TRUOC MOI THU. auth.uid() la NULL khi goi bang service_role,
  -- nen Edge Function cung khong lach qua duoc — ham nay la cua trang GV.
  select exists (
    select 1 from public.students s
     where s.id = p_student_id and s.created_by = (select auth.uid())
  ) into v_owned;

  if not v_owned then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  -- Tra ca luot CHUA NOP (submitted_at is null = bo do) — thong tin that.
  return query
  select pa.id, pa.exam_id, e.title, pa.scope, pa.part::smallint,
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

-- ════════════════════════════════════════════════════════════════════════════
-- practice_weak_questions(student, exam default null) -> table(...) — cho trang GV
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_weak_questions(
  p_student_id uuid,
  p_exam_id    uuid default null
)
returns table (
  question_no    smallint,
  part           smallint,
  times_answered integer,
  times_wrong    integer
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

  -- CHI dem tren luot da nop. Output KHONG co question_text/correct_answer/
  -- explanation — so lan sai khong noi ra dap an la gi (cung ly do exam_question_stats).
  return query
  select q.question_no, q.part,
         count(*)::integer as times_answered,
         count(*) filter (where not pa.is_correct)::integer as times_wrong
  from public.practice_answers pa
  join public.practice_attempts att on att.id = pa.attempt_id
  join public.questions q on q.id = pa.question_id
  where att.student_id = p_student_id
    and att.submitted_at is not null
    and (p_exam_id is null or att.exam_id = p_exam_id)
  group by q.question_no, q.part
  order by times_wrong desc, q.question_no;
end;
$$;

comment on function public.practice_weak_questions(uuid, uuid) is
  'Dem so lan sai tung cau trong cac luot da nop, cho GV so huu HS do. Khong tra dap an.';

revoke all on function public.practice_weak_questions(uuid, uuid) from public, anon;
grant execute on function public.practice_weak_questions(uuid, uuid) to authenticated;
