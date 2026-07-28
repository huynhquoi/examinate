-- RLS — CLAUDE.md NEVER #1, #2
--
-- MÔ HÌNH TRUY CẬP:
--
--   anon / authenticated  ──✗──> questions, question_groups,
--                                attempt_answers, score_conversion
--   GV (authenticated)    ──✓──> exams, students, exam_attempts (của chính mình)
--   service_role          ──✓──> tất cả (bypass RLS — đó là Edge Function)
--
-- Học sinh KHÔNG có tài khoản. Mọi đường đi của học sinh qua Edge Function bằng
-- service_role. Client học sinh vẫn dùng anon key, nhưng anon key không mở được gì.
--
-- LƯU Ý QUAN TRỌNG: "bảng bật RLS mà không có policy nào" = DENY cho
-- anon/authenticated, nhưng service_role vẫn đọc được vì nó bypass RLS. Đó
-- chính là hành vi mong muốn. Ngược lại, bảng KHÔNG bật RLS là bảng mở toang
-- cho bất kỳ ai có anon key — nên phải bật tường minh trên MỌI bảng.

-- ════════════════════════════════════════════════════════════════════════════
-- Bật RLS trên toàn bộ 7 bảng. Không có ngoại lệ.
-- ════════════════════════════════════════════════════════════════════════════
alter table exams            enable row level security;
alter table question_groups  enable row level security;
alter table questions        enable row level security;
alter table students         enable row level security;
alter table exam_attempts    enable row level security;
alter table attempt_answers  enable row level security;
alter table score_conversion enable row level security;

-- ════════════════════════════════════════════════════════════════════════════
-- KHÔNG CÓ POLICY — cố ý. Deny-all với anon và authenticated.
--
--   questions        → chứa correct_answer + explanation (NEVER #1, #2)
--   question_groups  → chứa transcript, và audio/image_url
--   attempt_answers  → chỉ Edge Function ghi (sync-answers)
--   score_conversion → chỉ Edge Function / hàm chấm điểm đọc
--
-- Đừng thêm policy nào cho 4 bảng trên. Nếu thấy cần, nghĩa là đang đi sai
-- đường — thứ cần là một Edge Function, không phải một policy.
-- ════════════════════════════════════════════════════════════════════════════

-- ════════════════════════════════════════════════════════════════════════════
-- GV — chỉ thao tác trên dữ liệu mình tạo.
-- Dự án hiện có 1 GV, nhưng `created_by = auth.uid()` vẫn đúng và không đắt hơn.
-- ════════════════════════════════════════════════════════════════════════════

create policy "GV toan quyen tren de cua minh"
  on exams for all
  to authenticated
  using      (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

create policy "GV toan quyen tren hoc sinh cua minh"
  on students for all
  to authenticated
  using      (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

-- exam_attempts không có created_by — quyền thừa hưởng từ đề.
-- Đề của tôi thì attempt trên đề đó cũng của tôi.
create policy "GV toan quyen tren attempt thuoc de cua minh"
  on exam_attempts for all
  to authenticated
  using (
    exists (
      select 1 from exams e
      where e.id = exam_attempts.exam_id
        and e.created_by = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from exams e
      where e.id = exam_attempts.exam_id
        and e.created_by = (select auth.uid())
    )
  );

-- ════════════════════════════════════════════════════════════════════════════
-- GRANT — lớp phòng thủ thứ hai, ĐỘC LẬP với RLS.
--
-- Supabase bản mới KHÔNG tự expose bảng mới ra Data API (`auto_expose_new_tables`
-- để trống). Nghĩa là mặc định không role nào có DML — kể cả `service_role`.
-- Phải cấp tường minh, nếu không Edge Function sẽ fail toàn bộ.
--
-- Mặc định của Supabase vẫn để lại REFERENCES/TRIGGER/**TRUNCATE** cho
-- anon/authenticated. TRUNCATE là vấn đề thật: **RLS KHÔNG áp dụng cho
-- TRUNCATE**, nên một policy chặt đến đâu cũng không cản được nó xoá sạch bảng.
-- Thu hồi tất cả rồi cấp lại đúng thứ cần.
-- ════════════════════════════════════════════════════════════════════════════

-- Sạch bảng trước — CẢ service_role. Mặc định của Supabase cấp sẵn TRUNCATE cho
-- cả ba role; `grant select,insert,update,delete` KHÔNG thu hồi nó, phải revoke
-- tường minh. anon sẽ không được cấp lại gì.
revoke all on all tables    in schema public from anon, authenticated, service_role;
revoke all on all sequences in schema public from anon, authenticated, service_role;
revoke all on all functions in schema public from anon, authenticated, service_role;

-- service_role = Edge Function. Cần DML trên mọi bảng; nó bypass RLS.
-- KHÔNG có TRUNCATE: Edge Function không có lý do gì để xoá sạch một bảng, và
-- giới hạn thiệt hại nếu key đó rò là đáng giá một dòng code.
grant select, insert, update, delete on all tables in schema public to service_role;

-- GV (authenticated). RLS ở trên vẫn lọc tiếp theo `created_by = auth.uid()`.
-- GRANT quyết định "được chạm bảng nào", RLS quyết định "được chạm dòng nào".
grant select, insert, update, delete on exams         to authenticated;
grant select, insert, update, delete on students      to authenticated;
grant select, insert, update, delete on exam_attempts to authenticated;

-- CỐ Ý không cấp gì cho `authenticated` trên:
--   questions, question_groups  → nhập đề qua script service_role, không qua GV client
--   attempt_answers             → chỉ Edge Function ghi; GV xem điểm qua get-result
--   score_conversion            → chỉ hàm chấm điểm đọc
--
-- CỐ Ý không cấp gì cho `anon` trên bất kỳ bảng nào. Học sinh đi qua Edge
-- Function, không qua PostgREST.
