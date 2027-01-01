-- NULL means the class has no fee yet; 0 means the class is free.
alter table public.classes
  add column tuition_fee integer
    constraint classes_tuition_fee_range check (tuition_fee between 0 and 1000000000);

-- Keep the pair out of the primary key: PostgREST would read it as a second classes-students link and reject students(count).
create table public.class_tuition_overrides (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  amount integer not null check (amount between 0 and 1000000000),
  reason text not null check (char_length(reason) between 1 and 300),
  set_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (class_id, student_id)
);

-- student_id has no foreign key on purpose: deleting a student must not change what was collected.
create table public.tuition_entries (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  class_id uuid not null references public.classes (id) on delete restrict,
  student_id uuid not null,
  student_name text not null,
  kind text not null check (kind in ('payment', 'refund')),
  amount integer not null check (amount between 1 and 1000000000),
  paid_on date not null,
  method text not null check (method in ('cash', 'transfer')),
  note text check (char_length(note) <= 300),
  recorded_by uuid references auth.users (id) on delete set null,
  recorded_at timestamptz not null default clock_timestamp(),
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  void_reason text check (char_length(void_reason) between 1 and 300),
  constraint tuition_entries_void_pair check ((voided_at is null) = (void_reason is null))
);
create index tuition_entries_class_student_idx on public.tuition_entries (class_id, student_id) where voided_at is null;
create index tuition_entries_class_paid_on_idx on public.tuition_entries (class_id, paid_on) where voided_at is null;

alter table public.class_tuition_overrides enable row level security;
alter table public.tuition_entries enable row level security;
revoke all on public.class_tuition_overrides, public.tuition_entries from public, anon, authenticated, service_role;

-- The only place that computes what a student owes. Checks no permission itself.
create function public.tuition_student_rows(p_class_ids uuid[])
returns table (
  class_id uuid, student_id uuid, full_name text, is_member boolean, has_override boolean, override_reason text,
  due integer, net bigint, outstanding bigint, overpaid bigint, left_net bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with ledger as (
    select e.class_id, e.student_id,
           coalesce(sum(case e.kind when 'payment' then e.amount else -e.amount end) filter (where e.voided_at is null), 0) as net,
           (array_agg(e.student_name order by e.recorded_at desc, e.id))[1] as last_name
      from public.tuition_entries e
     where e.class_id = any (p_class_ids)
     group by e.class_id, e.student_id
  ), members as (
    select s.class_id, s.id as student_id from public.students s where s.class_id = any (p_class_ids)
  ), people as (
    select coalesce(m.class_id, l.class_id) as class_id,
           coalesce(m.student_id, l.student_id) as student_id,
           m.student_id is not null as is_member,
           coalesce(l.net, 0)::bigint as net,
           l.last_name
      from members m
      full join ledger l on l.class_id = m.class_id and l.student_id = m.student_id
  ), priced as (
    select p.*, coalesce(s.full_name, p.last_name) as full_name,
           p.is_member and o.student_id is not null as has_override,
           case when p.is_member then o.reason end as override_reason,
           case when p.is_member then coalesce(o.amount, c.tuition_fee) end as due
      from people p
      join public.classes c on c.id = p.class_id
      left join public.students s on s.id = p.student_id
      left join public.class_tuition_overrides o on o.class_id = p.class_id and o.student_id = p.student_id
  )
  select r.class_id, r.student_id, r.full_name, r.is_member, r.has_override, r.override_reason, r.due, r.net,
         case when r.is_member then greatest(0, coalesce(r.due, 0) - r.net) else 0 end,
         case when r.is_member then greatest(0, r.net - coalesce(r.due, 0)) else 0 end,
         case when r.is_member then 0 else r.net end
    from priced r;
$$;

-- For every class: due + overpaid + left_net = collected + outstanding.
create function public.tuition_class_totals(p_class_ids uuid[])
returns table (
  class_id uuid, due bigint, collected bigint, outstanding bigint, overpaid bigint, left_net bigint,
  member_count integer, debtor_count integer, unset_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
         coalesce(sum(r.due), 0)::bigint,
         coalesce(sum(r.net), 0)::bigint,
         coalesce(sum(r.outstanding), 0)::bigint,
         coalesce(sum(r.overpaid), 0)::bigint,
         coalesce(sum(r.left_net), 0)::bigint,
         (count(*) filter (where r.is_member))::integer,
         (count(*) filter (where r.outstanding > 0))::integer,
         (count(*) filter (where r.is_member and r.due is null))::integer
    from public.classes c
    left join public.tuition_student_rows(p_class_ids) r on r.class_id = c.id
   where c.id = any (p_class_ids)
   group by c.id;
$$;

-- Classes the caller may see, optionally narrowed to one teacher.
create function public.tuition_visible_classes(p_teacher_id uuid)
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (public.app_role() in ('admin', 'teacher')) is not true then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return (
    select coalesce(array_agg(c.id), '{}')
      from public.classes c
     where (p_teacher_id is null or c.teacher_id = p_teacher_id)
       and public.can_manage_class(c.id)
  );
end;
$$;

create function public.class_tuition_fee_set(p_class_id uuid, p_fee integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.class_schedule_gate(p_class_id);
  if p_fee not between 0 and 1000000000 then
    raise exception 'fee_invalid' using errcode = '22023';
  end if;
  update public.classes c set tuition_fee = p_fee where c.id = p_class_id;
end;
$$;

create function public.tuition_override_set(p_class_id uuid, p_student_id uuid, p_amount integer, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(btrim(p_reason, E' \t\n\r'), '');
begin
  perform public.class_schedule_gate(p_class_id);
  perform 1 from public.classes c where c.id = p_class_id for update;
  if not exists (select 1 from public.students s where s.id = p_student_id and s.class_id = p_class_id) then
    raise exception 'student_not_in_class' using errcode = '22023';
  end if;
  if p_amount is null then
    delete from public.class_tuition_overrides o where o.class_id = p_class_id and o.student_id = p_student_id;
    return;
  end if;
  if p_amount not between 0 and 1000000000 then
    raise exception 'amount_invalid' using errcode = '22023';
  elsif v_reason is null then
    raise exception 'reason_required' using errcode = '22023';
  elsif char_length(v_reason) > 300 then
    raise exception 'reason_too_long' using errcode = '22023';
  end if;
  insert into public.class_tuition_overrides as o (class_id, student_id, amount, reason, set_by)
  values (p_class_id, p_student_id, p_amount, v_reason, auth.uid())
  on conflict (class_id, student_id) do update
    set amount = excluded.amount, reason = excluded.reason, set_by = excluded.set_by, updated_at = now();
end;
$$;

create function public.tuition_entry_add(
  p_request_id uuid, p_class_id uuid, p_student_id uuid, p_kind text, p_amount integer,
  p_paid_on date, p_method text, p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(p_note, E' \t\n\r'), '');
  v_same public.tuition_entries;
  v_name text;
  v_net bigint;
  v_id uuid;
begin
  perform public.class_schedule_gate(p_class_id);
  -- Writes of one class run one at a time, so the net below cannot change before the insert.
  perform 1 from public.classes c where c.id = p_class_id for update;

  select * into v_same from public.tuition_entries e where e.request_id = p_request_id;
  if found then
    if (v_same.class_id, v_same.student_id, v_same.kind, v_same.amount, v_same.paid_on, v_same.method, v_same.note, v_same.recorded_by)
       is not distinct from (p_class_id, p_student_id, p_kind, p_amount, p_paid_on, p_method, v_note, auth.uid()) then
      return v_same.id;
    end if;
    raise exception 'request_conflict' using errcode = '22023';
  end if;

  if p_request_id is null then
    raise exception 'request_conflict' using errcode = '22023';
  elsif (p_kind in ('payment', 'refund')) is not true then
    raise exception 'kind_invalid' using errcode = '22023';
  elsif (p_amount between 1 and 1000000000) is not true then
    raise exception 'amount_invalid' using errcode = '22023';
  elsif (p_paid_on between date '2020-01-01' and (now() at time zone 'Asia/Saigon')::date) is not true then
    raise exception 'date_invalid' using errcode = '22023';
  elsif (p_method in ('cash', 'transfer')) is not true then
    raise exception 'method_invalid' using errcode = '22023';
  elsif char_length(v_note) > 300 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;

  select r.full_name, r.net into v_name, v_net
    from public.tuition_student_rows(array[p_class_id]) r where r.student_id = p_student_id;
  if not found then
    raise exception 'student_not_in_class' using errcode = '22023';
  elsif p_kind = 'refund' and v_net < p_amount then
    raise exception 'refund_exceeds_paid' using errcode = '22023';
  end if;

  insert into public.tuition_entries
    (request_id, class_id, student_id, student_name, kind, amount, paid_on, method, note, recorded_by)
  values (p_request_id, p_class_id, p_student_id, v_name, p_kind, p_amount, p_paid_on, p_method, v_note, auth.uid())
  returning id into v_id;
  return v_id;
exception
  when unique_violation then
    raise exception 'request_conflict' using errcode = '22023';
end;
$$;

create function public.tuition_entry_void(p_entry_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(btrim(p_reason, E' \t\n\r'), '');
  v_entry public.tuition_entries;
  v_net bigint;
begin
  -- An unknown entry leaves class_id NULL, which the gate refuses with the same error as someone else's class.
  select * into v_entry from public.tuition_entries e where e.id = p_entry_id;
  perform public.class_schedule_gate(v_entry.class_id);
  perform 1 from public.classes c where c.id = v_entry.class_id for update;
  select * into v_entry from public.tuition_entries e where e.id = p_entry_id;

  if v_entry.voided_at is not null then
    raise exception 'entry_already_voided' using errcode = '22023';
  elsif v_reason is null then
    raise exception 'reason_required' using errcode = '22023';
  elsif char_length(v_reason) > 300 then
    raise exception 'reason_too_long' using errcode = '22023';
  end if;
  select r.net into v_net
    from public.tuition_student_rows(array[v_entry.class_id]) r where r.student_id = v_entry.student_id;
  if v_entry.kind = 'payment' and v_net < v_entry.amount then
    raise exception 'void_makes_negative' using errcode = '22023';
  end if;
  update public.tuition_entries e
     set voided_at = clock_timestamp(), voided_by = auth.uid(), void_reason = v_reason
   where e.id = p_entry_id;
end;
$$;

create function public.class_tuition(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.class_schedule_gate(p_class_id);
  return jsonb_build_object(
    'tuition_fee', (select c.tuition_fee from public.classes c where c.id = p_class_id),
    'totals', (select to_jsonb(t) - 'class_id' from public.tuition_class_totals(array[p_class_id]) t),
    'students', (
      select coalesce(jsonb_agg(to_jsonb(r) - 'class_id' order by r.is_member desc, r.full_name, r.student_id), '[]'::jsonb)
        from public.tuition_student_rows(array[p_class_id]) r));
end;
$$;

create function public.class_tuition_entries(p_class_id uuid, p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.class_schedule_gate(p_class_id);
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', e.id,
             'student_id', e.student_id,
             'student_name', e.student_name,
             'kind', e.kind,
             'amount', e.amount,
             'paid_on', e.paid_on,
             'method', e.method,
             'note', e.note,
             'recorded_at', e.recorded_at,
             'recorded_by_name', case when e.recorded_by is null then 'Tài khoản đã xoá' else coalesce(rs.full_name, ru.email::text) end,
             'voided_at', e.voided_at,
             'voided_by_name', case when e.voided_at is null then null
                                    when e.voided_by is null then 'Tài khoản đã xoá'
                                    else coalesce(vs.full_name, vu.email::text) end,
             'void_reason', e.void_reason) order by e.paid_on desc, e.recorded_at desc, e.id), '[]'::jsonb)
      from public.tuition_entries e
      left join auth.users ru on ru.id = e.recorded_by
      left join public.students rs on rs.user_id = e.recorded_by
      left join auth.users vu on vu.id = e.voided_by
      left join public.students vs on vs.user_id = e.voided_by
     where e.class_id = p_class_id
       and (p_student_id is null or e.student_id = p_student_id)
  );
end;
$$;

create function public.tuition_overview(p_teacher_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := public.tuition_visible_classes(p_teacher_id);
begin
  return (
    with totals as materialized (select * from public.tuition_class_totals(v_ids))
    select jsonb_build_object(
      'totals', (
        select jsonb_build_object(
                 'due', coalesce(sum(t.due), 0),
                 'collected', coalesce(sum(t.collected), 0),
                 'outstanding', coalesce(sum(t.outstanding), 0),
                 'overpaid', coalesce(sum(t.overpaid), 0),
                 'left_net', coalesce(sum(t.left_net), 0),
                 'member_count', coalesce(sum(t.member_count), 0),
                 'debtor_count', coalesce(sum(t.debtor_count), 0),
                 'unset_count', coalesce(sum(t.unset_count), 0))
          from totals t),
      'classes', (
        select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object(
                 'class_name', c.name, 'teacher_id', c.teacher_id, 'ended_at', c.ended_at, 'tuition_fee', c.tuition_fee)
                 order by c.ended_at is not null, c.name, c.id), '[]'::jsonb)
          from totals t join public.classes c on c.id = t.class_id),
      'debtors', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'student_id', r.student_id, 'full_name', r.full_name, 'class_id', c.id, 'class_name', c.name,
                 'due', r.due, 'net', r.net, 'outstanding', r.outstanding)
                 order by r.outstanding desc, r.full_name, r.student_id), '[]'::jsonb)
          from public.tuition_student_rows(v_ids) r join public.classes c on c.id = r.class_id
         where r.outstanding > 0))
  );
end;
$$;

create function public.tuition_monthly(p_from date, p_to date, p_teacher_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := public.tuition_visible_classes(p_teacher_id);
  v_from date;
  v_to date;
begin
  if (isfinite(p_from) and isfinite(p_to) and p_from <= p_to) is not true then
    raise exception 'range_invalid' using errcode = '22023';
  end if;
  v_from := date_trunc('month', p_from::timestamp)::date;
  v_to := date_trunc('month', p_to::timestamp)::date;
  if v_from + interval '23 months' < v_to then
    raise exception 'range_invalid' using errcode = '22023';
  end if;
  return (
    select jsonb_agg(jsonb_build_object(
             'month', to_char(m.month, 'YYYY-MM'),
             'paid', s.paid, 'refunded', s.refunded, 'net', s.paid - s.refunded) order by m.month)
      from generate_series(v_from::timestamp, v_to::timestamp, interval '1 month') m (month)
      cross join lateral (
        select coalesce(sum(e.amount) filter (where e.kind = 'payment'), 0) as paid,
               coalesce(sum(e.amount) filter (where e.kind = 'refund'), 0) as refunded
          from public.tuition_entries e
         where e.class_id = any (v_ids)
           and e.voided_at is null
           and e.paid_on >= m.month::date
           and e.paid_on < (m.month + interval '1 month')::date) s
  );
end;
$$;

revoke all on function public.tuition_student_rows(uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.tuition_class_totals(uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.tuition_visible_classes(uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_tuition_fee_set(uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.tuition_override_set(uuid, uuid, integer, text) from public, anon, authenticated, service_role;
revoke all on function public.tuition_entry_add(uuid, uuid, uuid, text, integer, date, text, text) from public, anon, authenticated, service_role;
revoke all on function public.tuition_entry_void(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.class_tuition(uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_tuition_entries(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.tuition_overview(uuid) from public, anon, authenticated, service_role;
revoke all on function public.tuition_monthly(date, date, uuid) from public, anon, authenticated, service_role;
grant execute on function public.class_tuition_fee_set(uuid, integer) to authenticated;
grant execute on function public.tuition_override_set(uuid, uuid, integer, text) to authenticated;
grant execute on function public.tuition_entry_add(uuid, uuid, uuid, text, integer, date, text, text) to authenticated;
grant execute on function public.tuition_entry_void(uuid, text) to authenticated;
grant execute on function public.class_tuition(uuid) to authenticated;
grant execute on function public.class_tuition_entries(uuid, uuid) to authenticated;
grant execute on function public.tuition_overview(uuid) to authenticated;
grant execute on function public.tuition_monthly(date, date, uuid) to authenticated;
