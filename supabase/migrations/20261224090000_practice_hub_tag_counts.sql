-- Per-tag visible exam counts for the hub chips, in ONE query (avoids the PostgREST 1000-row cap).
-- The audio condition MUST match has_listening in practice_hub_page so a chip count equals the list it opens.
create or replace function public.practice_hub_tags(p_listening_only boolean)
returns table (id uuid, name text, exam_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, count(e.id)::integer as exam_count
  from public.tags t
  left join public.exam_tags et on et.tag_id = t.id
  left join public.exams e
    on e.id = et.exam_id
   and e.is_disabled = false
   and (
     not coalesce(p_listening_only, false)
     or exists (
       select 1 from public.question_groups g
       where g.exam_id = e.id and g.audio_url is not null
     )
   )
  group by t.id, t.name
  order by t.name;
$$;

comment on function public.practice_hub_tags(boolean) is
  'Hub luyen tap: moi tag kem so de is_disabled=false (loc audio neu listening_only).';

revoke all on function public.practice_hub_tags(boolean) from public, anon, authenticated;
grant execute on function public.practice_hub_tags(boolean) to service_role;
