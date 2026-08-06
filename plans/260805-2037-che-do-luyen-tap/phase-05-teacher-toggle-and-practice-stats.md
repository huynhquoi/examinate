# Phase 05 — Client GV: bật/tắt `practice_enabled` + lịch sử/thống kê theo em

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** M · **Phụ thuộc:** 01

Công tắc luyện tập từng đề (kèm cảnh báo CÓ ĐIỀU KIỆN), badge ở danh sách đề, và một trang xem lịch sử + câu hay sai nhất của **một học sinh**.

## Context

- [plan.md](plan.md) · [phase 01](phase-01-migration-practice-tables-and-rpc.md) (2 RPC cho `authenticated`, mã lỗi `42501`)
- Mẫu để bắt chước: `src/features/teacher/use-results.ts:31-48` (gọi RPC `security definer`, dịch `raise` ASCII sang tiếng Việt) · `src/features/teacher/publish-toggle.tsx` (hai chiều KHÔNG đối xứng: bật là một click, tắt phải xác nhận) · `src/features/teacher/components/question-stats-table.tsx` (bảng thống kê)
- Trang sẽ chạm: `src/routes/teacher/exam-attempts.tsx` (168 dòng — sát trần 200) · `src/routes/teacher/exams.tsx` · `src/routes/teacher/students.tsx`
- Route table: `src/routes/teacher/teacher-app.tsx`

## Key Insights

**Công tắc BẬT là cái cần xác nhận, không phải công tắc TẮT — ngược `PublishToggle`.**
Ở `PublishToggle` việc nguy hiểm là RÚT đề (đẩy cả lớp đang thi ra ngoài), nên nút Rút mới có hộp xác nhận. Ở đây ngược hẳn: **TẮT luyện tập không hại ai** (không ai đang mất gì, lượt đang làm vẫn nộp được — `grade_practice_attempt` không kiểm `practice_enabled`), còn **BẬT là mở đáp án 200 câu cho cả roster**. Hộp xác nhận thuộc chiều BẬT. Copy nguyên `PublishToggle` rồi đổi nhãn là làm sai chỗ nguy hiểm.

**Cảnh báo phải CÓ ĐIỀU KIỆN, vì hai tình huống khác nhau một trời một vực.**

| Tình huống | Câu chữ |
|---|---|
| `is_published = false` (đề đã đóng — ca dùng chính) | "Bật luyện tập nghĩa là **mọi em trong danh sách** xem được đáp án và giải thích của đề này ngay sau khi luyện, không cần bạn mở gì thêm." |
| `is_published = true` (đề ĐANG MỞ THI) | Nền `destructive`: "**Đề này đang mở thi.** Bật luyện tập là phát đáp án cho lớp trong lúc còn có em chưa nộp. Đóng đề trước, hoặc chọn đề khác." + nút vẫn bấm được nhưng nhãn đổi thành "Tôi hiểu, vẫn bật" |

Một câu chung cho cả hai thì hoặc quá nhẹ cho ca thứ hai, hoặc kêu sói với ca thứ nhất — mà ca thứ nhất là ca GV làm hằng tuần. Rủi ro #2 của biên bản chính là ca thứ hai, và UI **biết chính xác** mình đang ở ca nào: `exams.is_published` nằm ngay đó.

**Badge ở danh sách đề là chỗ rủi ro #2 thực sự bị bắt.**
Hộp xác nhận chỉ bảo vệ đúng giây phút bấm. Cái làm GV *phát hiện* mình đã bật nhầm ba tuần trước là một badge "Luyện tập: đang mở" nằm cạnh badge `is_published` trên `/teacher/exams`. Một dòng JSX, một field thêm vào query — và nó biến một lỗi âm thầm thành một lỗi nhìn thấy. Ghi nhớ tiền lệ: `review_unlocked_at` được dời từ `exams` sang `exam_attempts` chính vì "cờ trên `exams` mà quên tắt" là cái bẫy đã biết (§4). Ở đây cờ **buộc phải** ở `exams` (nó gác cả đề), nên cái bù là làm nó luôn nhìn thấy được.

**Thống kê phải đi qua RPC, không có đường khác.**
"Câu hay sai nhất" cần `question_no` và `part` — hai cột của `questions`, bảng deny-all với `authenticated` (NEVER #2). Nên hai hàm `security definer` ở phase 01 không phải lựa chọn kiến trúc mà là điều kiện. Hệ quả đẹp: ba bảng luyện tập **không cần grant nào** cho `authenticated`, và allow-list 4 bảng ở `schema-invariants.sql:203` không phải sửa.

**Ghi chú từ review phase 01 (M2) — xác nhận trước khi build UI.** `practice_weak_questions(student_id, exam_id default null)` khi gọi KHÔNG kèm `exam_id` gộp thống kê theo `(question_no, part)` XUYÊN QUA mọi đề em ấy đã luyện — vì `question_no` là số cố định theo cấu trúc TOEIC (Part 5 luôn 101-130 ở MỌI đề, CLAUDE.md §3), nên "câu 101 đề A" và "câu 101 đề B" là hai câu hỏi khác nhau nhưng bị gộp thành một dòng nếu bộ lọc đề ở `student-practice.tsx` để ở "Tất cả". Đây đúng chữ ký hàm trong phase 01 (không lỗi), nhưng trang GV PHẢI mặc định lọc theo một đề cụ thể khi hiện bảng câu-hay-sai (component `part-picker`/bộ lọc đề ở Requirements dưới đã có sẵn, chỉ cần default không phải "Tất cả" cho bảng NÀY riêng — `PracticeHistoryTable` thì "Tất cả" vẫn đúng vì nó không gộp theo question_no).

**Bảng câu-hay-sai của luyện tập KHÁC `question-stats-table.tsx`, đừng dùng lại.**
Cùng trông như nhau, khác mẫu số: `exam_question_stats` chia cho **số học sinh đã nộp** của một đề (một em một lượt); ở đây mẫu số là **số lượt em ấy đã luyện câu đó** (một em nhiều lượt, mỗi câu số lượt khác nhau vì em ấy luyện part khác nhau). Dùng lại component nghĩa là một cột tên `graded_total` mang nghĩa khác — đúng loại nhầm lẫn làm GV đọc sai số liệu. Component mới, nhỏ.

**Trang thống kê vào bằng `/teacher/students/:studentId/practice`, không phải một mục nav mới.**
Commission là per-student (quyết định #9). Một route con của `students` thì "theo từng em" là **cấu trúc**, không phải một cái dropdown phải chọn đúng. Không thêm mục nav, không thêm trang tổng quan (`teacher-app.tsx` đã ghi rõ: không có trang tổng quan riêng, YAGNI).

**`exam-attempts.tsx` đang 168 dòng.** Thêm `<PracticeToggle>` inline là vượt 200. Component riêng ngay từ đầu, trang chỉ thêm ~4 dòng.

## Requirements

### `src/features/teacher/use-practice-stats.ts`

| Hook | Việc |
|---|---|
| `usePracticeHistory(studentId)` | `rpc('practice_history', { p_student_id })`. Dịch `42501` → "Học sinh này không phải của bạn." |
| `usePracticeWeakQuestions(studentId, examId \| null)` | `rpc('practice_weak_questions', ...)`. `enabled` khi đã có ít nhất một lượt ĐÃ NỘP — bảng toàn số 0 trông như hệ thống hỏng (cùng ghi chú `useQuestionStats`) |

Type `PracticeAttemptRow`, `PracticeWeakQuestion` khai ở đây, khớp `returns table` của phase 01.

### `src/features/teacher/use-practice-toggle.ts`

```ts
useSetPracticeEnabled()   // update exams set practice_enabled; invalidate ['teacher','exams']
```

Qua PostgREST + RLS "GV toan quyen tren de cua minh" — **không** Edge Function (cùng lý do đầu `use-exam-links.ts`). Không hook riêng để đọc: thêm `practice_enabled` vào `useExams` là đủ.

### `src/features/teacher/use-attempts.ts`

`TeacherExam` += `practice_enabled: boolean`; câu `select` của `useExams` += `practice_enabled`. **Chỉ THÊM** — `verify:results-csv` và các trang khác không đụng.

### `src/features/teacher/components/practice-toggle.tsx`

```tsx
type Props = { examId: string; practiceEnabled: boolean; isPublished: boolean }
```

- `practiceEnabled = false` → nút "Mở luyện tập" → **hộp xác nhận** với câu chữ theo `isPublished` (bảng ở Key Insights)
- `practiceEnabled = true` → dòng trạng thái + nút "Tắt luyện tập" (một click, **không** xác nhận) + nếu `isPublished` thì kèm cảnh báo `destructive` thường trực "Đề đang mở thi VÀ đang mở luyện tập"
- Lỗi mutation hiện tại chỗ, cùng khuôn `PublishToggle`

### `src/routes/teacher/exam-attempts.tsx`

Thêm `<PracticeToggle>` vào khối trạng thái đề đã có. Không đổi gì khác.

### `src/routes/teacher/exams.tsx`

Badge "Luyện tập: đang mở" cạnh badge `is_published`, chỉ hiện khi `practice_enabled`.

### `src/routes/teacher/students.tsx` + `components/student-row.tsx`

`StudentRow` thêm một `<Link to={/teacher/students/${student.id}/practice}>Luyện tập</Link>`. Một cột, không state mới.

### `src/routes/teacher/student-practice.tsx` (mới)

```
← Học sinh · <tên em>
[bộ lọc đề: Tất cả | <từng đề em ấy đã luyện>]
<PracticeHistoryTable>       — Ngày · Đề · Phạm vi (Part 5 / Full test) · Đúng/Tổng · Điểm · Thời gian làm
<PracticeWeakQuestionsTable> — Câu · Part · Đã làm · Sai · Tỉ lệ
```

- Lượt **chưa nộp** hiện dạng mờ + nhãn "bỏ dở", không ẩn (nó là thông tin thật: em ấy mở rồi thôi)
- "Thời gian làm" = `submitted_at - started_at`. Với lượt bỏ dở → "—", **không** hiện khoảng cách tới `now()` (nó chỉ nói em ấy bỏ dở bao lâu rồi, không nói em ấy đã làm bao lâu)
- `total_score` NULL với `scope = 'part'` → hiện "—", **không** hiện 0 (một part lẻ không có điểm quy đổi, phase 01)
- Chưa có lượt nào → một dòng nói rõ, kèm câu "Đề phải được **mở luyện tập** thì em ấy mới luyện được" + link tới `/teacher/exams`

### `src/routes/teacher/teacher-app.tsx`

`<Route path="students/:studentId/practice" element={<TeacherStudentPractice />} />` trong nhánh `RequireAuth`.

## Related Code Files

**Tạo:**
- `src/features/teacher/use-practice-stats.ts`
- `src/features/teacher/use-practice-toggle.ts`
- `src/features/teacher/components/practice-toggle.tsx`
- `src/features/teacher/components/practice-history-table.tsx`
- `src/features/teacher/components/practice-weak-questions-table.tsx`
- `src/routes/teacher/student-practice.tsx`

**Sửa:**
- `src/features/teacher/use-attempts.ts` — `TeacherExam` + `useExams` select += `practice_enabled`
- `src/routes/teacher/exam-attempts.tsx` — thêm `<PracticeToggle>`
- `src/routes/teacher/exams.tsx` — badge
- `src/routes/teacher/students.tsx` + `components/student-row.tsx` — link "Luyện tập"
- `src/routes/teacher/teacher-app.tsx` — route mới

## Implementation Steps

1. `use-attempts.ts`: thêm `practice_enabled` vào type + select
2. `use-practice-toggle.ts` + `practice-toggle.tsx` (câu chữ theo `isPublished`)
3. Cắm vào `exam-attempts.tsx`; badge ở `exams.tsx`
4. `use-practice-stats.ts` — 2 hook, dịch `42501`
5. `practice-history-table.tsx` + `practice-weak-questions-table.tsx`
6. `student-practice.tsx` + route + link ở `student-row.tsx`
7. `npm run typecheck && npm run lint && npm run verify:results-csv && npm run verify:publish-toggle`

Bước 7 chạy `verify:results-csv` + `verify:publish-toggle` vì bước 1 và bước 3 chạm đúng hai chỗ đó.

## Todo List

- [ ] `practice_enabled` vào `TeacherExam` + `useExams` (chỉ THÊM)
- [ ] `useSetPracticeEnabled` qua PostgREST + RLS, không Edge Function
- [ ] `practice-toggle.tsx` — xác nhận ở chiều **BẬT**, không ở chiều tắt
- [ ] Câu chữ cảnh báo rẽ theo `isPublished` (2 bản, bảng ở Key Insights)
- [ ] Cảnh báo thường trực khi cả hai cờ cùng bật
- [ ] Badge "Luyện tập: đang mở" ở `/teacher/exams`
- [ ] `usePracticeHistory` + `usePracticeWeakQuestions`, dịch `42501`
- [ ] `practice-history-table.tsx` — lượt bỏ dở hiện mờ; `total_score` NULL → "—" không phải 0
- [ ] `practice-weak-questions-table.tsx` — component MỚI, không dùng lại `question-stats-table`
- [ ] `student-practice.tsx` + bộ lọc đề + trạng thái rỗng có lối ra
- [ ] Route `students/:studentId/practice` + link ở `student-row.tsx`
- [ ] typecheck + lint + `verify:results-csv` + `verify:publish-toggle`
- [ ] Mọi file sửa/tạo đều dưới 200 dòng

## Success Criteria

- [ ] Bật luyện tập cho đề đã đóng → hộp xác nhận câu chữ **bình thường**, bấm là xong
- [ ] Bật luyện tập cho đề **đang mở thi** → hộp `destructive`, nhãn "Tôi hiểu, vẫn bật"
- [ ] Cả hai cờ cùng bật → cảnh báo **thường trực** trên trang đề đó
- [ ] Tắt luyện tập → một click, **không** hộp xác nhận
- [ ] Tắt luyện tập trong lúc một em đang luyện → em ấy **vẫn nộp được** và vẫn thấy đáp án
- [ ] Badge "Luyện tập: đang mở" hiện đúng trên `/teacher/exams`, mất khi tắt
- [ ] Trang `/teacher/students/:id/practice` hiện đủ mọi lượt, mới nhất trên đầu
- [ ] Lượt `scope='part'` → cột Điểm hiện "—", KHÔNG hiện 0
- [ ] Lượt bỏ dở → hiện mờ, nhãn "bỏ dở", Thời gian làm "—"
- [ ] Bảng câu hay sai sắp theo số lần sai giảm dần; **không** cột nào có `question_text` / `correct_answer`
- [ ] Gọi trang với `studentId` của GV khác → "Học sinh này không phải của bạn.", không mã Postgres
- [ ] Em chưa luyện lần nào → dòng giải thích + link tới `/teacher/exams`
- [ ] `verify:results-csv` + `verify:publish-toggle` xanh (không hồi quy)

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Copy `PublishToggle` → xác nhận đặt sai chiều | Ghi rõ ở Key Insights + Success Criteria kiểm cả hai chiều |
| Bật nhầm đề đang mở thi | Cảnh báo `destructive` lúc bấm **và** badge ở danh sách đề (bắt được cả lỗi từ ba tuần trước) |
| Bật rồi quên tắt | Badge + checklist §9 (phase 06). Cờ ở `exams` là bắt buộc — bù bằng việc luôn nhìn thấy |
| Dùng lại `question-stats-table` → GV đọc sai mẫu số | Component riêng; cột đặt tên theo nghĩa mới |
| `exam-attempts.tsx` vượt 200 dòng | `PracticeToggle` là component riêng ngay từ bước 2 |
| Thêm field vào `TeacherExam` làm vỡ trang khác | Chỉ THÊM. `verify:results-csv` canh |
| Hiện 0 điểm cho lượt luyện một part | Success Criteria kiểm; nguồn gốc là CHECK ở phase 01 |

## Security Considerations

- Mọi ghi đi qua PostgREST + RLS `exams.created_by = auth.uid()`; **không** service_role ở client
- Hai hàm thống kê gate `students.created_by = auth.uid()` ở dòng đầu (phase 01). Client dịch `42501`, không tự kiểm lại
- Ba bảng luyện tập **không có grant nào** cho `authenticated` → không đường nào đọc thẳng qua PostgREST
- Output hai hàm không có `question_text` / `correct_answer` / `explanation`: số lần sai không nói ra đáp án, nên §8 không chi phối (cùng lập luận `exam_question_stats`)
- Trang mới nằm trong subtree `/teacher` (lazy) → không kéo vào bundle trang thi hay trang luyện tập

## Next Steps

Phase 06: E2E + browser thật + `CLAUDE.md`.
