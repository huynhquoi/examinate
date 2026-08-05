-- Link lớp thay link từng em. CLAUDE.md §4.
--
-- ─── TRỤC THIẾT KẾ ──────────────────────────────────────────────────────────
--
-- Link là GIẤY VÀO CỬA. Token attempt vẫn là credential của phiên thi:
--
--   /j/:slug ──nhập tên──> join_exam_link ──> token ──> /t/:token (đường cũ)
--
-- Nghĩa là 5 edge function thi, logic giờ, clamp, cron auto-grade và chấm điểm
-- KHÔNG bị đụng. Bảng này chỉ thêm một cửa vào phía trước chúng.
--
-- ─── VÌ SAO RPC, KHÔNG PHẢI 3 LỜI GỌI TỪ EDGE FUNCTION ──────────────────────
--
-- supabase-js không mở được transaction. `uses++` và `insert attempt` rời nhau thì
-- 30 em bấm cùng lúc 14:00 đều đọc `uses = 0` rồi cùng ghi → vượt cap. `for update`
-- trên hàng link trong MỘT transaction là cách duy nhất đúng. Cùng lý do đã dùng ở
-- `import_exam` và `edit_exam_group`.
--
-- ─── VÌ SAO KHOÁ (link_id, student_id), KHÔNG PHẢI (exam_id, student_id) ─────
--
-- Trigger `protect_submitted_attempt` chặn xoá bài đã nộp ở MỌI role, kể cả
-- `service_role`. Khoá theo ĐỀ thì em nào nộp rồi là VĨNH VIỄN không thi lại được và
-- GV không có đường cứu. Khoá theo LINK thì cho thi lại = tạo link mới. Đó là lý do
-- duy nhất khiến việc bỏ đường "sinh link từng em" không mất năng lực nào.
--
-- ─── MỌI `raise` LÀ ASCII THUẦN ─────────────────────────────────────────────
--
-- PostgREST 14.15 không serialize được non-ASCII trong `raise exception`: nó bỏ luôn
-- JSON lỗi và trả `text/plain "Something went wrong"` + 500, mất sạch code/message/
-- hint (HANDOFF §2, đã đo trực tiếp). Định dạng `TOKEN: mo ta ASCII`; Edge Function
-- tách ở dấu `:` đầu rồi dịch sang tiếng Việt cho học sinh.

-- ════════════════════════════════════════════════════════════════════════════
-- exam_links
-- ════════════════════════════════════════════════════════════════════════════
create table exam_links (
  id      uuid primary key default gen_random_uuid(),
  -- restrict, không cascade: xoá đề mà mất dấu vết link đã phát là không chấp nhận.
  exam_id uuid not null references exams (id) on delete restrict,

  -- Thứ nằm trong URL học sinh nhận. UUID nên không đoán được — cùng loại phòng thủ
  -- với `exam_attempts.token`, và cùng lý do để DB sinh chứ không phải client.
  slug uuid not null unique default gen_random_uuid(),

  label       text,  -- "Lop A1 — buoi chieu"; chỉ để GV tự nhận ra link nào là link nào
  class_label text,  -- set thì CHỈ học sinh lớp đó join được; null = cả roster

  -- CHỈ gác việc VÀO. Hạn làm bài nằm ở `exam_attempts.expires_at` + deadline từng
  -- section — hai thứ khác nhau, đừng gộp.
  expires_at timestamptz not null,

  -- Phanh bắt buộc cho một endpoint GHI mở cho `anon`. Trần 200 vì lớp lớn nhất mô
  -- hình này nhắm tới còn xa dưới đó; số lớn hơn là dấu hiệu gõ sai, không phải nhu cầu.
  max_uses integer not null check (max_uses between 1 and 200),
  uses     integer not null default 0 check (uses >= 0),

  -- CHẶN link. KHÔNG xoá: bài đang làm dưới link đó phải sống tiếp.
  --
  -- Công tắc HAI CHIỀU: trang GV có "Chặn" và "Mở lại" (mở lại đặt cột này về NULL và
  -- đẩy `expires_at` ra, giữ NGUYÊN slug). Một chiều thì GV mất luôn cái URL đã phát
  -- cho cả lớp và phải phát URL mới cho 30 em.
  revoked_at timestamptz,

  created_at timestamptz not null default now(),

  -- Lớp cuối cùng chặn vượt cap. `for update` trong hàm là lớp đầu; CHECK ở đây bắt
  -- được cả đường ghi tay từ Studio.
  constraint uses_within_cap check (uses <= max_uses)
);

comment on table exam_links is
  'Link lop: giay vao cua cho mot de. Hoc sinh nhap ho ten de doi lay token attempt.';

create index exam_links_exam_idx on exam_links (exam_id, created_at desc);

-- KHÔNG có `created_by` — quyền thừa hưởng từ đề, đúng khuôn `exam_attempts`. Chủ
-- roster suy ra từ `exams.created_by`. Ít một cột state là ít một đường lệch.

-- ════════════════════════════════════════════════════════════════════════════
-- exam_attempts: link_id + rejoin_count
-- ════════════════════════════════════════════════════════════════════════════

alter table exam_attempts
  -- restrict: xoá link không được kéo bài thi theo. Xoá cứng chỉ đi được khi link
  -- chưa sinh attempt nào — FK tự cưỡng chế, client chỉ cần dịch `23503`.
  add column link_id uuid references exam_links (id) on delete restrict,

  -- Tín hiệu DUY NHẤT mô hình link lớp cho về "có người gõ tên em này ở máy khác".
  -- Chấp nhận rủi ro chiếm bài (tên là credential) mà không nhìn thấy nó thì khác với
  -- chấp nhận có nhìn thấy.
  add column rejoin_count integer not null default 0 check (rejoin_count >= 0);

comment on column exam_attempts.link_id is
  'Link da sinh ra attempt nay. NULL voi attempt tao truoc khi co link lop.';
comment on column exam_attempts.rejoin_count is
  'So lan nhap lai ho ten de vao lai bai nay. Tin hieu gian lan, khong phai so do.';

-- Một em MỘT attempt trên MỘT link. Partial index: attempt cũ (`link_id` null) vẫn
-- hợp lệ, nên migration này chạy được trên DB đang có dữ liệu.
create unique index exam_attempts_link_student_uniq
  on exam_attempts (link_id, student_id) where link_id is not null;

-- ════════════════════════════════════════════════════════════════════════════
-- RLS + GRANT
--
-- Bảng mới KHÔNG tự có quyền nào (`20260731090000_lock_default_privileges.sql` thu
-- hồi ở tầng default privileges). Quên `grant` là Edge Function và trang GV chết —
-- fail-closed nên sẽ ồn ào, nhưng ồn ào lúc 14:00 ngày thi vẫn là mất buổi thi.
-- ════════════════════════════════════════════════════════════════════════════

alter table exam_links enable row level security;

-- Cùng khuôn policy `exam_attempts`: không có `created_by`, quyền đi qua đề.
create policy "GV toan quyen tren link thuoc de cua minh"
  on exam_links for all
  to authenticated
  using (
    exists (
      select 1 from exams e
      where e.id = exam_links.exam_id
        and e.created_by = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from exams e
      where e.id = exam_links.exam_id
        and e.created_by = (select auth.uid())
    )
  );

-- Không TRUNCATE cho role nào (RLS không áp dụng cho TRUNCATE).
grant select, insert, update, delete on exam_links to service_role;
grant select, insert, update, delete on exam_links to authenticated;

-- `anon` KHÔNG được gì: học sinh đi qua Edge Function, không qua PostgREST.

-- ════════════════════════════════════════════════════════════════════════════
-- join_exam_link(slug, ho ten) -> { token, rejoined }
--
-- THỨ TỰ CÁC BƯỚC LÀ TÍNH ĐÚNG, không phải chuyện sắp xếp cho gọn:
--
--   · resume TRƯỚC khi kiểm cap — em đã join thì đã tiêu một `use`; kiểm cap trước
--     thì lớp đủ 30/30, một em reload mất localStorage là bị chặn khỏi CHÍNH bài
--     mình đang làm.
--   · attempt sống của cùng ĐỀ trước, của cùng LINK sau — GV nghi link lộ thì rút
--     link và phát link mới; tìm theo link mới trước là cả lớp nhận attempt trắng.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.join_exam_link(p_slug uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link       public.exam_links;
  v_exam       record;
  v_norm       text;
  v_ids        uuid[];
  v_student_id uuid;
  v_attempt_id uuid;
  v_token      uuid;
begin
  -- 1. Khoá hàng link tới hết transaction. Đây là thứ chặn 30 em cùng vượt cap.
  select * into v_link
    from public.exam_links
   where slug = p_slug
     for update;

  if not found
     or v_link.revoked_at is not null
     or now() >= v_link.expires_at then
    -- Bốn lý do (không tồn tại / đã rút / hết hạn / đề chưa mở) dùng CHUNG một mã.
    -- Phân biệt là cho người dò slug biết họ đang dò đúng hướng.
    raise exception 'LINK_INVALID: link not found, revoked or expired'
      using errcode = 'P0002';
  end if;

  -- 2. Đề phải đang mở. `is_published` là công tắc GV bấm; link còn sống mà đề đã
  --    đóng thì vẫn không vào được — hai công tắc, đúng §9.
  select e.created_by, e.is_published, e.duration_listening, e.duration_reading
    into v_exam
    from public.exams e
   where e.id = v_link.exam_id;

  if not found or not v_exam.is_published then
    raise exception 'LINK_INVALID: exam not open'
      using errcode = 'P0002';
  end if;

  -- 3. Khớp tên trong roster của CHỦ ĐỀ.
  --
  --    Chuẩn hoá = hạ chữ thường + gộp khoảng trắng. KHÔNG bỏ dấu: `unaccent` làm
  --    "Hoa" khớp "Hoa" — ghép sai người tệ hơn là bắt em ấy gõ lại.
  --
  --    `array_agg` chứ KHÔNG `select ... into`: `into` gặp nhiều dòng thì lấy dòng
  --    đầu và KHÔNG báo lỗi. Hai em cùng tên trong một lớp là chuyện thật, và ghép
  --    sai người là lỗi tệ nhất hệ thống này tạo ra được — em A làm bài, điểm vào sổ
  --    em B, không ai phát hiện.
  v_norm := lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g'));

  select array_agg(s.id) into v_ids
    from public.students s
   where s.created_by = v_exam.created_by
     and (v_link.class_label is null or s.class_label = v_link.class_label)
     and lower(regexp_replace(btrim(s.full_name), '\s+', ' ', 'g')) = v_norm;

  if v_ids is null then
    raise exception 'NAME_NOT_IN_ROSTER: no student in roster matches this name'
      using errcode = 'P0002';
  end if;

  if array_length(v_ids, 1) > 1 then
    -- KHÔNG nói tên nào — tên là credential (thông báo không được liệt kê roster).
    raise exception 'NAME_AMBIGUOUS: % students share this normalised name',
      array_length(v_ids, 1)
      using errcode = 'P0002';
  end if;

  v_student_id := v_ids[1];

  -- 4. Attempt SỐNG của cùng ĐỀ, bất kể link nào sinh ra nó.
  select a.id into v_attempt_id
    from public.exam_attempts a
   where a.exam_id = v_link.exam_id
     and a.student_id = v_student_id
     and a.status in ('pending', 'in_progress')
     and a.expires_at > now()
   order by a.created_at desc
   limit 1;

  -- 5. Không có bài đang sống → attempt dưới CHÍNH LINK NÀY, mọi status. Nhập lại
  --    tên trên link đã nộp thì về đúng bài cũ, không sinh bài trắng thứ hai.
  if v_attempt_id is null then
    select a.id into v_attempt_id
      from public.exam_attempts a
     where a.link_id = v_link.id
       and a.student_id = v_student_id
     order by a.created_at desc
     limit 1;
  end if;

  if v_attempt_id is not null then
    update public.exam_attempts
       set rejoin_count = rejoin_count + 1
     where id = v_attempt_id
     returning token into v_token;

    return jsonb_build_object('token', v_token, 'rejoined', true);
  end if;

  -- 6. Cap — SAU resume. Xem khối ghi chú đầu hàm.
  if v_link.uses >= v_link.max_uses then
    raise exception 'LINK_FULL: link used %/% slots', v_link.uses, v_link.max_uses
      using errcode = 'P0002';
  end if;

  -- 7. Attempt mới. `token` và `status` để DB tự đặt (`default gen_random_uuid()` /
  --    `'pending'`) — không sinh ở tầng nào khác.
  --
  --    `expires_at` phủ trọn thời lượng đề + 30 phút dư cho phần mở đầu bài nghe và
  --    độ trễ mạng. Nó KHÔNG phải deadline làm bài: deadline từng section tính từ
  --    `listening_started_at` / `reading_started_at` (`attempt_deadlines`).
  insert into public.exam_attempts (exam_id, student_id, link_id, expires_at)
  values (
    v_link.exam_id, v_student_id, v_link.id,
    now()
      + make_interval(secs => v_exam.duration_listening + v_exam.duration_reading)
      + make_interval(mins => 30)
  )
  returning token into v_token;

  update public.exam_links
     set uses = uses + 1
   where id = v_link.id;

  return jsonb_build_object('token', v_token, 'rejoined', false);
end;
$$;

comment on function public.join_exam_link(uuid, text) is
  'Doi (slug link, ho ten) thanh token attempt trong MOT transaction. Resume truoc khi kiem cap.';

revoke all on function public.join_exam_link(uuid, text) from public, anon, authenticated;
grant execute on function public.join_exam_link(uuid, text) to service_role;
