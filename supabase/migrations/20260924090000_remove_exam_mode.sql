-- Gỡ hẳn chế độ thi thử — app chỉ còn luyện tập. Phase 01 của
-- plans/260923-1557-chuyen-app-sang-luyen-tap.
-- Xem plans/reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md (A1-A4).
--
-- ─── THỨ TỰ DROP LÀ TÍNH ĐÚNG, KHÔNG PHẢI CHO GỌN ───────────────────────────
--
-- 1. Unschedule cron TRƯỚC khi drop hàm nó gọi — không thì job vẫn chạy 5 phút/lần
--    và lỗi mãi trong `cron.job_run_details` (hàm bên dưới đã biến mất).
-- 2. Drop trigger + hàm bảo vệ TRƯỚC khi drop bảng `exam_attempts` — dù
--    `drop table` không kích trigger row-level (trigger DELETE không chạy khi cả
--    bảng biến mất), tách bước này ra là cách không phụ thuộc vào chi tiết đó.
-- 3. Drop hàm SQL còn lại của đường thi.
-- 4. Drop bảng CON TRƯỚC CHA: `attempt_answers` → `exam_attempts` (có `link_id` FK
--    sang `exam_links`) → `exam_links`.
-- 5. Thêm cờ `is_disabled` — MỘT cờ thay `is_published` + `practice_enabled`.
--    Dữ liệu cũ: `is_disabled = not practice_enabled` (đề đang ẩn khỏi luyện tập
--    vẫn ẩn; đề đang mở vẫn mở). Đề MỚI mặc định HIỆN (`default false`) —
--    `import_exam` không set cờ nào nên tự đúng.
-- 6. plpgsql KHÔNG theo dõi phụ thuộc — hàm còn sống mà tham chiếu bảng/cột vừa
--    drop phải được `create or replace` (hoặc `drop` + `create` khi đổi kiểu trả
--    về) TRONG CÙNG migration này, trước khi cột cũ biến mất ở bước 7.
-- 7. Drop cột cờ cũ, sau khi mọi hàm đã hết tham chiếu tới chúng.
--
-- pg_cron extension GIỮ (vô hại, đảo được). Mọi revoke/grant chép y bản migration
-- gốc của từng hàm.

-- ════════════════════════════════════════════════════════════════════════════
-- 1. Cron — unschedule TRƯỚC khi drop hàm nó gọi
-- ════════════════════════════════════════════════════════════════════════════
select cron.unschedule(jobid) from cron.job where jobname = 'auto-grade-expired-attempts';

-- ════════════════════════════════════════════════════════════════════════════
-- 2. Trigger + hàm bảo vệ bài đã nộp
-- ════════════════════════════════════════════════════════════════════════════
drop trigger if exists protect_submitted_attempt on public.exam_attempts;
drop function if exists public.protect_submitted_attempt();

-- ════════════════════════════════════════════════════════════════════════════
-- 3. Hàm SQL của đường thi thử — không còn caller nào sau khi bảng bị drop
-- ════════════════════════════════════════════════════════════════════════════
drop function if exists public.grade_expired_attempts();
drop function if exists public.grade_attempt(uuid);
drop function if exists public.attempt_deadlines(uuid);
drop function if exists public.add_stall_credit(uuid, integer);
drop function if exists public.exam_question_stats(uuid);
drop function if exists public.remap_scaled_scores();
drop function if exists public.regrade_exam_answers(uuid, uuid);
drop function if exists public.join_exam_link(uuid, text);

-- ════════════════════════════════════════════════════════════════════════════
-- 4. Bảng — con trước cha
-- ════════════════════════════════════════════════════════════════════════════
drop table if exists public.attempt_answers;
drop table if exists public.exam_attempts;
drop table if exists public.exam_links;

-- ════════════════════════════════════════════════════════════════════════════
-- 5. Cờ mới: is_disabled thay is_published + practice_enabled
-- ════════════════════════════════════════════════════════════════════════════
alter table public.exams add column is_disabled boolean not null default false;

update public.exams set is_disabled = not practice_enabled;

comment on column public.exams.is_disabled is
  'GV an de khoi hoc vien (hub + dictation). Mac dinh hien ngay khi tao (A2).';

-- ════════════════════════════════════════════════════════════════════════════
-- 6. Hàm còn sống tham chiếu cờ/bảng cũ — sửa TRONG migration này
-- ════════════════════════════════════════════════════════════════════════════

-- ─── edit_exam_group — bỏ cổng "đề đang mở thì không sửa" + khối đếm attempt ──
--
-- Thân chép từ `20260805090000_edit_exam_group_function.sql` (bản duy nhất),
-- bỏ Cổng 2 (`is_published`/`EDIT_PUBLISHED`) và khối đếm `exam_attempts` phục vụ
-- `RegradePrompt` (trang đó đã gỡ — không còn regrade để mà hỏi). Trả
-- `{ok, orphaned_media}`, bỏ `answers_changed`/`submitted_count`.
--
-- Cấu trúc khoá cứng (Cổng 3/4, media mồ côi) GIỮ NGUYÊN — không đổi phần đó.
create or replace function public.edit_exam_group(payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_teacher_id  uuid := (payload ->> 'teacher_id')::uuid;
  v_exam_id     uuid := (payload ->> 'exam_id')::uuid;
  v_group       jsonb := payload -> 'group';
  v_group_id    uuid := (v_group ->> 'id')::uuid;

  v_old_audio   text;
  v_old_image   text;
  v_new_audio   text := v_group ->> 'audio_url';
  v_new_image   text := v_group ->> 'image_url';

  v_want        integer;
  v_distinct    integer;
  v_have        integer;
  v_matched     integer;
  v_written     integer := 0;
  v_rows        integer;

  v_orphaned    jsonb := '[]'::jsonb;
  v_question    jsonb;
begin
  if v_teacher_id is null or v_exam_id is null or v_group_id is null then
    raise exception 'EDIT_BAD_PAYLOAD: teacher_id, exam_id and group.id are required'
      using errcode = '22023';
  end if;
  if jsonb_typeof(payload -> 'questions') is distinct from 'array' then
    raise exception 'EDIT_BAD_PAYLOAD: questions must be an array, got %',
      coalesce(jsonb_typeof(payload -> 'questions'), 'null')
      using errcode = '22023';
  end if;

  -- ── Cổng 1: đề có phải của GV này không ───────────────────────────────────
  if not exists (
    select 1 from public.exams e
     where e.id = v_exam_id and e.created_by = v_teacher_id
  ) then
    raise exception 'EDIT_NOT_OWNER: exam not found or not yours'
      using errcode = '42501';
  end if;

  -- ── Cổng 2: group thuộc đúng đề này ────────────────────────────────────────
  select g.audio_url, g.image_url into v_old_audio, v_old_image
    from public.question_groups g
   where g.id = v_group_id and g.exam_id = v_exam_id;

  if not found then
    raise exception 'EDIT_GROUP_NOT_FOUND: group does not belong to this exam'
      using errcode = 'P0002';
  end if;

  -- ── Cổng 3: tập câu phải khớp CHÍNH XÁC ────────────────────────────────────
  v_want := jsonb_array_length(payload -> 'questions');

  select count(distinct (q ->> 'id')::uuid)::integer into v_distinct
    from jsonb_array_elements(payload -> 'questions') q;
  if v_distinct <> v_want then
    raise exception 'EDIT_QUESTION_SET_MISMATCH: duplicate question id in payload'
      using errcode = '22023';
  end if;

  select count(*)::integer into v_have
    from public.questions cur where cur.group_id = v_group_id;

  select count(*)::integer into v_matched
    from jsonb_array_elements(payload -> 'questions') q
    join public.questions cur
      on cur.id = (q ->> 'id')::uuid and cur.group_id = v_group_id;

  -- Ba con số bằng nhau ⟺ hai tập trùng khít. Thiếu phép so `v_have` thì payload
  -- gửi 2/3 câu vẫn lọt, và câu thứ ba giữ nội dung cũ trong im lặng.
  if v_want <> v_have or v_matched <> v_want then
    raise exception 'EDIT_QUESTION_SET_MISMATCH: group has % questions, payload sent % (% matched)',
      v_have, v_want, v_matched
      using errcode = '22023';
  end if;

  -- ── Ghi ───────────────────────────────────────────────────────────────────
  update public.question_groups set
    audio_url              = v_new_audio,
    audio_duration_seconds = (v_group ->> 'audio_duration_seconds')::integer,
    image_url              = v_new_image,
    passages               = coalesce(v_group -> 'passages', '[]'::jsonb),
    transcript             = v_group ->> 'transcript'
  where id = v_group_id;

  for v_question in select * from jsonb_array_elements(payload -> 'questions') loop
    update public.questions set
      question_text  = v_question ->> 'question_text',
      option_a       = v_question ->> 'option_a',
      option_b       = v_question ->> 'option_b',
      option_c       = v_question ->> 'option_c',
      option_d       = v_question ->> 'option_d',
      correct_answer = v_question ->> 'correct_answer',
      explanation    = v_question ->> 'explanation'
    where id = (v_question ->> 'id')::uuid and group_id = v_group_id;

    get diagnostics v_rows = row_count;
    v_written := v_written + v_rows;
  end loop;

  -- Đếm lại thứ vừa ghi. Không phải nghi Postgres đếm sai — mà vì một `continue`
  -- thêm vào vòng lặp ở phiên sau sẽ ghi thiếu trong im lặng.
  if v_written <> v_want then
    raise exception 'EDIT_WRITE_MISMATCH: updated % rows but payload had %',
      v_written, v_want
      using errcode = '22023';
  end if;

  -- ── Media mồ côi: path CŨ nào không còn được trỏ tới ──────────────────────
  if v_old_audio is not null and v_old_audio is distinct from v_new_audio then
    v_orphaned := v_orphaned || to_jsonb(v_old_audio);
  end if;
  if v_old_image is not null and v_old_image is distinct from v_new_image then
    v_orphaned := v_orphaned || to_jsonb(v_old_image);
  end if;

  return jsonb_build_object('ok', true, 'orphaned_media', v_orphaned);
end;
$$;

comment on function public.edit_exam_group(jsonb) is
  'Ghi tron mot nhom cau trong mot transaction. Khoa cau truc: tap question id phai khop chinh xac. '
  'Sua duoc bat ky luc nao - khong con khoa is_published.';

revoke all on function public.edit_exam_group(jsonb) from public, anon, authenticated;
grant execute on function public.edit_exam_group(jsonb) to service_role;

-- ─── practice_start_attempt — gate practice_enabled -> is_disabled ──────────
--
-- Chữ ký không đổi (`integer[]` từ migration `20260806200000`) nên `create or
-- replace` là đủ, không cần drop. Chỉ đổi điều kiện gate.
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
  'Mo hoac resume mot luot luyen tap (1+ part, tron Nghe+Doc tu do, hoac full test). '
  'Gate la is_disabled (khong con practice_enabled).';

revoke all on function public.practice_start_attempt(uuid, uuid, text, integer[], integer)
  from public, anon, authenticated;
grant execute on function public.practice_start_attempt(uuid, uuid, text, integer[], integer)
  to service_role;

-- ─── practice_dashboard_overview — cột trả về đổi tên, PHẢI drop trước ──────
--
-- Postgres không cho CREATE OR REPLACE đổi tên cột trong kiểu trả về của hàm
-- table-returning — phải drop rồi tạo lại (cùng lý do migration `20260806200000`
-- đã ghi cho `practice_start_attempt`/`practice_history`).
drop function public.practice_dashboard_overview();

create function public.practice_dashboard_overview()
returns table (
  exam_id            uuid,
  exam_title         text,
  is_disabled        boolean,
  total_attempts     integer,
  submitted_attempts integer,
  distinct_students  integer,
  avg_total_score    numeric
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Luoi an toan phu: gate that van la `where e.created_by = (select auth.uid())`
  -- ben duoi. Assert nay khong thay the menh de WHERE (van phai giu), nhung chan
  -- duoc ca service_role/JWT rong goi nham, va la tin hieu dau tien neu boi canh
  -- goi ham sai han.
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Left join de de chua ai luyen van hien voi so 0 — GV can thay "da bat ma chua
  -- ai luyen" la thong tin that, khong phai rac bi loc mat.
  return query
  select e.id as exam_id,
         e.title as exam_title,
         e.is_disabled,
         count(pa.id)::integer as total_attempts,
         count(pa.id) filter (where pa.submitted_at is not null)::integer
           as submitted_attempts,
         count(distinct pa.student_id)::integer as distinct_students,
         avg(pa.total_score) filter (where pa.scope = 'full' and pa.submitted_at is not null)
           as avg_total_score
  from public.exams e
  left join public.practice_attempts pa on pa.exam_id = e.id
  where e.created_by = (select auth.uid())
  group by e.id, e.title, e.is_disabled
  order by e.created_at desc;
end;
$$;

comment on function public.practice_dashboard_overview() is
  'Danh sach de cua GV goi ham kem thong ke luyen tap. 0 hang neu de khong phai cua GV nay.';

revoke all on function public.practice_dashboard_overview() from public, anon;
grant execute on function public.practice_dashboard_overview() to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- 7. Cột cờ cũ — xoá SAU khi mọi hàm đã hết tham chiếu
-- ════════════════════════════════════════════════════════════════════════════
alter table public.exams
  drop column is_published,
  drop column practice_enabled;
