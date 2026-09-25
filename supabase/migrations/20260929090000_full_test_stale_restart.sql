-- practice_start_attempt: luot full test DANG DO da qua 7200s → bo, tao luot moi.
--
-- Truoc day dong ho full test o client neo vao luc bam "Bat dau Nghe" (Date.now()),
-- nen F5 giua bai la duoc 120 phut moi — trai CLAUDE.md §6 ("dong ho chung KHONG
-- dung khi mat tien do"). Client gio neo vao `elapsedSeconds` (dong ho server tinh
-- tu started_at, tra ve boi practice-start). Lam vay thi luot bo do hom qua mo lai
-- hom nay se het gio ngay → phai coi luot do la da bo va cho bat dau luot moi.
--
-- Chi doi than ham (chu ky giu nguyen) nen create or replace la du; revoke/grant
-- chep y ban 20260926090000.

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

  -- Full test da troi het 7200s ma chua nop = luot BO DO: bo hang do de INSERT ben
  -- duoi tao luot MOI voi started_at = now(). Khong mat du lieu gi — dap an chi duoc
  -- ghi luc nop (`grade_practice_attempt`), luot dang do khong co hang
  -- practice_answers nao. Khong bo thi client neo dong ho vao started_at cu se het
  -- gio ngay va tu nop mot bai trong. `submitted_at is null` duoc danh gia LAI sau
  -- khoa hang neu mot lan nop dang chay song song, nen khong xoa nham luot vua nop.
  if p_scope = 'full' then
    delete from public.practice_attempts
     where student_id = p_student_id
       and exam_id = p_exam_id
       and scope = 'full'
       and submitted_at is null
       and started_at <= now() - interval '7200 seconds';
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
  '(bo qua p_self_timer client). Resume KHONG reset started_at; luot full do da qua '
  '7200s bi bo va tao luot moi.';

revoke all on function public.practice_start_attempt(uuid, uuid, text, integer[], integer)
  from public, anon, authenticated;
grant execute on function public.practice_start_attempt(uuid, uuid, text, integer[], integer)
  to service_role;
