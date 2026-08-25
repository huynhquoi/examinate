# Brainstorm: Dashboard thống kê luyện tập + lịch sử học sinh

## Commission
GV cần: (1) thống kê lượt luyện/1 đề, (2) câu hay sai/1 đề, (3) 1 học sinh đã luyện đề này mấy lần.
Học sinh cần: xem lịch sử luyện tập của mình, đã làm mấy lần, sai gì nhiều nhất.

## Phạm vi đã chốt
**Chỉ áp dụng cho chế độ luyện tập** (`practice_attempts`/`practice_answers`/`practice_identity_tokens`).
Thi thật (`exam_attempts`) không đụng tới.

## Hiện trạng (từ khảo sát codebase)
- Đã có: RPC `exam_question_stats(p_exam_id)` (câu hay sai — thi thật), `practice_history(p_student_id)` +
  `practice_weak_questions(p_student_id, p_exam_id)` (GV xem theo học sinh, trang
  `/teacher/students/:studentId/practice`). Cả hai theo pattern `SECURITY DEFINER` +
  `created_by = auth.uid()`.
- Chưa có: RPC tổng hợp theo ĐỀ (không lọc theo 1 học sinh) cho luyện tập; mọi thứ phía học sinh
  (không có `auth.uid()`, chỉ có `identityToken` từ `practice_identify`).
- Identity-token của học sinh hiện được validate qua Edge Function (`practice-hub`, `practice-start`,
  `dictation-start`) — chưa có tiền lệ RPC nhận token thẳng từ `anon`.

## Bốn mặt cần xây

1. **Sidebar học sinh — "Lịch sử"** ở shell `/`: danh sách mọi lượt luyện (mọi đề) — đề, ngày, scope, điểm.
2. **Tab "Lịch sử" trong từng đề** (cạnh tab chọn phần luyện): cùng dữ liệu, filter theo `exam_id` đang xem.
3. **Chi tiết 1 lượt làm**: đúng/sai từng câu + đáp án đúng + giải thích. Hợp lệ vì luyện tập không bị
   NEVER #1 chặn (§8: gate là `practice_enabled` + `submitted_at` + lọc theo scope, không phải
   `review_unlocked_at`).
4. **Phía GV**: tab Dashboard trong từng đề (tổng lượt luyện + câu hay sai tổng hợp mọi học sinh) +
   trang Dashboard tổng (bảng các đề: lượt luyện/số học sinh/điểm TB + top câu sai nhiều nhất toàn hệ thống).

## Hướng kỹ thuật đã chốt

**Hai đường dữ liệu riêng, theo đúng pattern đã có trong repo:**

- **Phía GV** (browser → supabase-js trực tiếp): RPC mới, `SECURITY DEFINER` + gate
  `created_by = auth.uid()` — đúng khuôn `exam_question_stats`/`practice_history`.
  Tái dùng: mở rộng `practice_weak_questions(p_exam_id, p_student_id)` cho `p_student_id NULL`
  = tổng hợp toàn bộ học sinh, tránh RPC riêng cho "câu hay sai theo đề" (DRY).
- **Phía học sinh** (không `auth.uid()`, chỉ `identityToken`): Edge Function mới (hoặc thêm action
  vào `practice-hub`) — validate token → `service_role` query trực tiếp bảng → trả JSON đã lọc đúng
  học sinh đó. Không dùng RPC lộ thẳng cho `anon` nhận token làm param, để giữ nhất quán với luồng
  identity-token hiện tại (toàn bộ đi qua Edge Function).

**Đường bị loại:** bảng cache/materialized view cho dashboard — quy mô 1 GV, ~30 hs/lớp, vài trăm
lượt luyện tối đa. RPC tính real-time là đủ; cache là over-engineering ở quy mô này (YAGNI).

## Rủi ro cần theo dõi khi lên plan
- RPC "câu hay sai theo đề" (không lọc học sinh) phải join `practice_answers` → `questions` —
  đảm bảo vẫn qua `SECURITY DEFINER` có gate ownership, không lộ `questions` cho client trực tiếp
  (NEVER #2 vẫn áp dụng dù đây là luyện tập).
- Edge Function học sinh mới phải validate `identityToken` thuộc `practice_identity_tokens` và chỉ
  trả dữ liệu của đúng `student_id` đó — không nhận `student_id` từ client.
- Tab "Lịch sử" trong đề + trang Dashboard GV nên tái dùng component bảng đã có
  (`practice-history-table.tsx`, `practice-weak-questions-table.tsx`) thay vì viết lại.

## Chưa giải quyết
- Chưa chốt tên route/tab chính xác, tên Edge Function mới, chữ ký RPC đầy đủ — để `/tkm:create-plan`
  quyết định khi phân phase.

## Bước tiếp theo
Chạy `/tkm:create-plan` với báo cáo này làm ngữ cảnh.
