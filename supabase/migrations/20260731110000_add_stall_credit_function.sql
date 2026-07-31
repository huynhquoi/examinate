-- Cộng bù thời gian audio bị đứng vì mạng. CLAUDE.md §6.
--
-- ─── VÌ SAO LÀ SQL FUNCTION, KHÔNG PHẢI read-modify-write ở Edge Function ───
--
-- Client báo stall nhiều lần trong một phiên, và hai báo cáo gối nhau là chuyện
-- thường (mạng chập chờn thì nó chập chờn liên tục). Đọc rồi ghi ở tầng ứng dụng
-- là mất bản cập nhật: hai request cùng đọc credit = 40, cùng ghi 40+30 = 70, thay
-- vì 100. Học sinh mất phần bù mà không ai biết.
--
-- `update ... set x = least(180, x + n)` là một câu, nguyên tử, không có cửa sổ race.
--
-- ─── CAP 180s Ở ĐÂY, KHÔNG TIN SỐ CLIENT GỬI ───────────────────────────────
--
-- Client gửi 9999 thì vẫn chỉ tới 180. `greatest(0, ...)` chặn số âm (gửi -500 để
-- tự siết deadline của mình thì vô nghĩa, nhưng cũng không cho).
--
-- Cap này còn được cưỡng chế lần hai bằng CHECK `between 0 and 180` ở schema —
-- hai lớp, cùng một con số.

create or replace function public.add_stall_credit(p_attempt_id uuid, p_seconds integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new integer;
begin
  update public.exam_attempts
     set stall_credit_seconds = least(180, stall_credit_seconds + greatest(0, p_seconds))
   where id = p_attempt_id
     and status = 'in_progress'
     -- Chỉ bù khi ĐANG ở Listening. Đã sang Reading thì audio không còn chạy, nên
     -- một báo cáo stall đến muộn không được nới deadline của section khác.
     and listening_started_at is not null
     and reading_started_at is null
   returning stall_credit_seconds into v_new;

  if not found then
    -- ASCII thuần: PostgREST 14.15 không serialize được non-ASCII trong exception
    -- (xem HANDOFF §2 và ghi chú trong grade_attempt).
    raise exception 'add_stall_credit: attempt % not in listening phase', p_attempt_id
      using errcode = 'P0002';
  end if;

  return v_new;
end;
$$;

comment on function public.add_stall_credit(uuid, integer) is
  'Cong stall credit, cap 180s server-side. Chi tac dung khi dang o phase Listening.';

revoke all on function public.add_stall_credit(uuid, integer) from public, anon, authenticated;
grant execute on function public.add_stall_credit(uuid, integer) to service_role;
