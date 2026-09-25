# Phase 05 — Trang quản lý học viên (GV)

## Context Links

- [plan.md](plan.md) · [brainstorm E1](../reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md)
- Hiện trạng: `src/routes/teacher/student-practice.tsx` (route `/teacher/students/:studentId/practice`, dùng RPC `practice_history(uuid)`
  — KHÔNG phân trang, `order by started_at`, định nghĩa ở `20260806200000_practice_multi_part.sql`; + `practice_weak_questions`),
  `src/features/teacher/use-practice-stats.ts`, `components/student-row.tsx` (link "Luyện tập"), `src/components/practice-history-table.tsx`
- Tái dùng: `src/features/result/practice-result/practice-result-view.tsx` (phase 03), `_shared/practice-review-payload.ts`
  (`buildPracticeReviewPayload(admin, studentId, attemptId)` tự kiểm sở hữu + `submitted_at`), `_shared/dictation-review-payload.ts` +
  `src/features/dictation/components/dictation-result-view.tsx` (phase 04), `src/components/numeric-pagination.tsx` (phase 02)
- Mẫu function GV: `supabase/functions/delete-exam/index.ts` (getUser → teacherId → kiểm sở hữu trước mọi thao tác)
- Luật: CLAUDE.md §7 (TanStack CHỈ `/teacher`), `teacher-breadcrumbs.ts` + `verify:breadcrumbs`

## Overview

- **Priority:** P2 · **Status:** ✓ DONE local (commit 2ed3ecc, verified offline/all) · **Effort:** 4h · **Phụ thuộc:** 03 + 04
- ✓ Bấm TÊN học viên ở `/teacher/students` → `/teacher/students/:studentId`: danh sách mọi lượt luyện tập + dictation (phân trang 20),
  mở chi tiết từng lượt bằng CHÍNH trang kết quả của HS.
- **Deviation:** kept `onSelect` callback instead of `detailHref` in `practice-history-table.tsx` for flexibility.
- **Remote deployment:** hoãn.

## Key Insights

1. **Row cap:** `practice_history(uuid)` trả mọi lượt qua PostgREST → cắt im lặng ở 1000. Thay bằng RPC phân trang có `total_count`
   (window). Bộ lọc "đề" của trang cần danh sách đề em đã luyện → RPC nhỏ riêng `practice_student_exams` (≤ số đề hàng) thay vì suy ra
   từ trang lịch sử hiện tại (chỉ 20 hàng — sai).
2. **Chi tiết lượt cần `correct_answer`** → service_role → Edge Function GV mới `teacher-attempt-detail` (`verify_jwt = true`).
   Gate = GV sở hữu HỌC SINH (`students.created_by = auth.uid()`), kiểm TRƯỚC khi dựng payload; sau đó gọi đúng helper của HS với
   `student_id` của chính hàng lượt → cấu trúc kiểm `submitted_at` + lọc scope giữ nguyên, không lối lộ mới.
   `verify_jwt` chỉ nói "có người đăng nhập"; sở hữu mới là gate (bài học `edit-exam?action=read`).
3. **TanStack ở đây là đúng chỗ** (subtree `/teacher`). `PracticeResultView`/`DictationResultView` presentational, không kéo TanStack
   ngược vào bundle HS — `verify:student-bundle` canh.
4. Route cũ `/teacher/students/:studentId/practice` bỏ (thay bằng trang mới); khối "câu hay sai" (`practice_weak_questions`) GIỮ trong tab
   Luyện tập — không xoá tính năng không ai yêu cầu xoá. Đổi tên file `student-practice.tsx` → `student-detail.tsx` (nội dung đổi hẳn).

## Requirements

- `/teacher/students`: tên là link (thay link "Luyện tập").
- `/teacher/students/:studentId`: PageHeader tên + mã + lớp; TabBar ["Luyện tập", "Dictation"].
  - Luyện tập: lọc đề (Tất cả/đề em đã luyện), bảng ngày · đề · badge part/Full test · x/y · điểm quy đổi (full) · thời gian · "Xem chi tiết";
    lượt bỏ dở mờ, không bấm được; phân trang 20; dưới là khối câu hay sai hiện có.
  - Dictation: bảng ngày · đề · Part + thứ tự đoạn · x/y ô · thời gian · "Xem chi tiết"; phân trang 20.
- Chi tiết: `/teacher/students/:studentId/practice/:attemptId` → `PracticeResultView`; `/…/dictation/:attemptId` → `DictationResultView`.
- Lượt của HS thuộc GV khác / không tồn tại → 403 gộp, thông báo tại chỗ.

## Architecture

### Migration `20260928090000_teacher_student_activity.sql`

```sql
drop function public.practice_history(uuid);
create function public.practice_history_page(p_student_id uuid, p_exam_id uuid, p_limit integer, p_offset integer)
returns table (attempt_id uuid, exam_id uuid, exam_title text, scope text, parts integer[], started_at timestamptz,
               submitted_at timestamptz, raw_correct integer, raw_total integer, total_score smallint,
               duration_seconds integer, total_count bigint)
language plpgsql stable security definer set search_path = ''
-- kiểm sở hữu y bản cũ (42501); lọc p_exam_id nếu có;
-- order by submitted_at desc nulls last, started_at desc; limit least(p_limit,50) offset greatest(p_offset,0)
create function public.practice_student_exams(p_student_id uuid)
returns table (exam_id uuid, exam_title text)            -- distinct đề em đã luyện, cùng kiểm sở hữu
create function public.dictation_history_page(p_student_id uuid, p_limit integer, p_offset integer)
returns table (attempt_id uuid, exam_id uuid, exam_title text, part smallint, order_index integer,
               correct_count integer, blanks_total integer, duration_seconds integer, submitted_at timestamptz, total_count bigint)
-- revoke all from public, anon; grant execute to authenticated (cùng khuôn practice_history cũ)
```

### Edge Function `teacher-attempt-detail` (MỚI, `verify_jwt = true`)

| Body | Luồng | Trả về | Lỗi |
|---|---|---|---|
| `{kind: 'practice' \| 'dictation', attemptId: uuid}` | getUser → teacherId → đọc `student_id` của lượt (bảng theo `kind`) → `students.created_by = teacherId`? → `buildPracticeReviewPayload(admin, studentId, attemptId)` / `buildDictationReviewPayload(...)` | payload y hệt payload HS nhận | 401 chưa đăng nhập · 400 body · 403 gộp (không có / không sở hữu / chưa nộp) · 500 |

### Frontend

```
/teacher/students/:studentId                        student-detail.tsx
  ├─ PageHeader (tên — useBreadcrumbLabel(full_name))
  ├─ TabBar: Luyện tập → StudentPracticeTab   (usePracticeHistoryPage, usePracticeStudentExams, weak-questions khối cũ)
  │          Dictation → StudentDictationTab  (useDictationHistoryPage)
  │          └─ NumericPagination (phase 02)
/teacher/students/:studentId/practice/:attemptId   teacher-practice-attempt.tsx   → useTeacherAttemptDetail('practice') → PracticeResultView
/teacher/students/:studentId/dictation/:attemptId  teacher-dictation-attempt.tsx  → useTeacherAttemptDetail('dictation') → DictationResultView
```
Breadcrumb (`teacher-breadcrumbs.ts`): `Học sinh › {tên}` · `Học sinh › {tên} › Lượt luyện tập` · `Học sinh › {tên} › Lượt dictation`
(crumb động = tên HS, không link; trang chi tiết lấy tên từ `useStudents()` đã cache).

## Related Code Files

### Tạo
- `supabase/migrations/20260928090000_teacher_student_activity.sql`
- `supabase/functions/teacher-attempt-detail/index.ts`
- `src/routes/teacher/{student-detail,teacher-practice-attempt,teacher-dictation-attempt}.tsx`
- `src/features/teacher/components/{student-practice-tab,student-dictation-tab,dictation-history-table}.tsx`
- `src/features/teacher/{use-student-activity,use-teacher-attempt-detail}.ts`
- `supabase/tests/teacher-student-activity.sql` (+ npm `test:student-activity`, `:remote`), `scripts/verify-teacher-attempt-detail.ts` (+ npm)

### Sửa
- `src/routes/teacher/teacher-app.tsx` (3 route, bỏ `students/:studentId/practice`), `teacher-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`
- `src/features/teacher/components/student-row.tsx` (tên là link), `src/features/teacher/use-practice-stats.ts` (bỏ `usePracticeHistory` cũ)
- `src/components/practice-history-table.tsx` (prop `detailHref(row)` để HS và GV dẫn tới route khác nhau)
- `supabase/config.toml` (comment `teacher-attempt-detail` — `verify_jwt` mặc định true, không cần khối), `supabase/tests/schema-invariants.sql`
  (allow-list hàm EXECUTE cho `authenticated`: bỏ `practice_history`, thêm 3 hàm mới), `supabase/tests/practice-mode.sql` (khối F gọi `practice_history(uuid)` → chuyển sang `practice_history_page`, giữ F1 "kiểu trả về không có `correct_answer`/`question_text`" và F5 "GV khác → 42501")
- `package.json`, `CLAUDE.md` (§10), `docs/deployment.md` (danh sách function)

### Xoá
- `src/routes/teacher/student-practice.tsx` (thay bằng `student-detail.tsx`)

## Implementation Steps

1. Migration + `teacher-student-activity.sql`: GV A không đọc được lịch sử HS của GV B (42501); 25 lượt → trang 1 = 20, `total_count = 25`;
   lọc đề; `practice_student_exams` distinct; `dictation_history_page` thứ tự mới nhất trước; `anon` không EXECUTE.
2. `teacher-attempt-detail` + `verify-teacher-attempt-detail.ts`: GV sở hữu → payload có `correct_answer`; GV khác → 403;
   lượt chưa nộp → 403; không token → 401; `kind` sai → 400.
3. Hooks TanStack + 2 tab + 2 trang chi tiết; `student-row.tsx`; routes + breadcrumbs.
4. `npm run build && npm run lint && npm run verify:offline && npm run test:student-activity && npm run verify:teacher-attempt-detail`.

## Todo List

- [x] Migration 3 RPC phân trang/sở hữu, drop `practice_history(uuid)`
- [x] SQL test sở hữu + phân trang
- [x] `teacher-attempt-detail` + verify
- [x] Trang học viên 2 tab + phân trang
- [x] 2 trang chi tiết tái dùng ResultView
- [x] Tên HS là link; routes; breadcrumbs + verify

## Success Criteria

```bash
npm run db:reset && npm run test:student-activity && npm run test:schema && npm run test:rls-teacher
npm run build && npm run lint && npm run verify:offline            # breadcrumbs + student-bundle xanh
npm run verify:teacher-attempt-detail && npm run verify:all
```
- Tay: `/teacher/students` → bấm tên → thấy cả lượt luyện tập (có thời gian) và dictation; "Xem chi tiết" → trang kết quả giống hệt HS thấy
  (Đúng/Sai/Bỏ qua, phân tích Part, [Chi tiết]); sửa `attemptId` trên URL thành lượt của HS GV khác (tạo bằng GV thứ hai local) → thông báo từ chối.

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Quên kiểm sở hữu HS trong function GV → GV đọc đáp án/lượt của HS người khác | Thấp | Trung bình (một GV thực tế) | Kiểm trước mọi đọc; test GV thứ hai trong verify script |
| Drop `practice_history(uuid)` làm gãy chỗ gọi còn sót | Trung bình | Thấp | `grep -rn "practice_history'" src scripts` = 0 trước merge; tsc |
| Bundle HS kéo TanStack qua ResultView | Thấp | Trung bình | ResultView presentational; `verify:student-bundle` |

## Security Considerations

- `teacher-attempt-detail` trả `correct_answer`/`explanation` → lối ra đáp án phía GV thứ hai (bên cạnh `edit-exam?action=read`);
  gate duy nhất = sở hữu học sinh, kiểm ở function trước mọi đọc. Ghi vào CLAUDE.md §8.
- RPC mới `security definer`, `set search_path = ''`, EXECUTE chỉ `authenticated`, tự kiểm `created_by = auth.uid()`.

## Triển khai remote (hoãn)

```bash
supabase db push                                          # 20260928090000 (drop practice_history cũ → deploy frontend ngay sau)
supabase functions deploy teacher-attempt-detail
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run test:student-activity:remote
```

## Next Steps

- Sau phase này: đợt remote tổng (nếu chưa làm từng phase) theo mục "Triển khai remote" của phase 01 + deploy function mới
  (`practice-exam`, `dictation-submit`, `dictation-history`, `teacher-attempt-detail`); cập nhật `docs/deployment.md`.
