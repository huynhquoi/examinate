# Phase 01 — Migration: RPC `edit_exam_group`

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** M · **Phụ thuộc:** —

Một hàm plpgsql ghi trọn một group (group + các câu của nó) trong MỘT transaction, tự chấm lại nếu đáp án đổi, và trả về danh sách file media đã thành mồ côi.

## Context

- [plan.md](plan.md) · [biên bản brainstorm](../reports/brainstorm-260804-2205-sua-de-da-nhap.md)
- Mẫu để bắt chước: `supabase/migrations/20260728120400_import_exam_function.sql` + `20260731130000_import_exam_assertions.sql` (`import_exam` — cùng hình dạng: payload jsonb, service_role only, tự assert số row)
- Hàm sẽ gọi: `public.grade_attempt(uuid)` — `20260731100000_grade_attempt_function.sql`
- Bất biến phải giữ: `supabase/tests/schema-invariants.sql:277`

## Key Insights

**Vì sao phải là RPC, không phải 2 lần `.update()` từ Edge Function.**
supabase-js không mở được transaction. Hai update rời nhau: update group thành công, update questions hỏng → group mang audio mới trong khi các câu vẫn nội dung cũ, và GV không biết. Cả repo đã trả giá cho all-or-nothing ở `import_exam`; đây là cùng một lý do.

**Vì sao chấm lại nằm TRONG hàm này, không ở Edge Function.**
Nếu EF ghi xong rồi mới loop `grade_attempt`, có một khoảng thời gian đáp án mới và điểm cũ cùng tồn tại. EF chết giữa loop thì khoảng đó thành vĩnh viễn. Trong cùng transaction thì không có khoảng nào.

**Vì sao hàm trả về path media mồ côi, không tự xoá.**
SQL không chạm được Storage. Nhưng SQL là thứ DUY NHẤT biết chắc path nào vừa bị thay. Trả về danh sách rồi để EF xoá sau khi commit: DB không bao giờ trỏ vào chỗ trống, và client không thể quên dọn.

**Mọi `raise` phải ASCII THUẦN.** PostgREST 14.15 không serialize được non-ASCII → trả `text/plain "Something went wrong"` + HTTP 500, mất sạch code/message (HANDOFF §2). Tiếng Việt để ở Edge Function.

## Requirements

### Chức năng

`edit_exam_group(payload jsonb) returns jsonb`

**Payload:**
```jsonc
{
  "teacher_id": "uuid",            // từ JWT ở EF, KHÔNG từ client
  "exam_id":    "uuid",
  "group": {
    "id": "uuid",
    "audio_url": "…/x.mp3" | null,
    "audio_duration_seconds": 41 | null,
    "image_url": "…/y.png" | null,
    "passages": ["…"],             // array, có thể rỗng
    "transcript": "…" | null
  },
  "questions": [                   // PHẢI đúng tập câu đang thuộc group này
    { "id": "uuid", "question_text": "…", "option_a": "…", "option_b": "…",
      "option_c": "…", "option_d": "…" | null,
      "correct_answer": "A", "explanation": "…" | null }
  ]
}
```

**Trả về:**
```jsonc
{ "regraded": 30, "changed": 12, "orphaned_media": ["<examId>/old-a.mp3"] }
```

### Cổng — theo đúng thứ tự này

| # | Kiểm | Sai thì |
|---|---|---|
| 1 | `exams.id = exam_id AND created_by = teacher_id` | `EDIT_NOT_OWNER: exam not found or not yours` · `42501` |
| 2 | `exams.is_published = false` | `EDIT_PUBLISHED: exam is published - unpublish before editing` · `42501` |
| 3 | `question_groups.id = group.id AND exam_id = exam_id` | `EDIT_GROUP_NOT_FOUND: group does not belong to this exam` · `P0002` |
| 4 | Tập `questions[].id` **khớp CHÍNH XÁC** tập `questions.id WHERE group_id = group.id` — không thừa, không thiếu | `EDIT_QUESTION_SET_MISMATCH: expected N questions, got M` · `22023` |

Cổng 4 là khoá cấu trúc. Không cho thêm câu, không cho xoá câu, không cho ghi đè câu của group khác.

Định dạng message: `TOKEN: mô tả ASCII`. EF tách ở dấu `:` đầu tiên để dịch sang tiếng Việt.

### Phi chức năng

- `language plpgsql`, `set search_path = ''`, tên bảng ghi đủ schema (`public.…`)
- SECURITY **INVOKER** (mặc định) — giống `import_exam`. Chỉ `service_role` được EXECUTE, mà `service_role` chỉ đến từ Edge Function
- KHÔNG cấp EXECUTE cho `authenticated`/`anon`/`public` → allow-list ở `schema-invariants.sql:277` **không đổi**
- `coalesce`/`least`/`greatest` để TRẦN, không qualify `pg_catalog.` (HANDOFF §2 — làm chết migration một lần)

## Architecture

```
Edge Function (service_role)
        │  rpc('edit_exam_group', { payload })
        ▼
┌──────────────────────────────────────────────┐
│ BEGIN (transaction ngầm của một lời gọi RPC) │
│  1. 4 cổng ở trên                            │
│  2. đọc audio_url/image_url CŨ vào biến      │
│  3. update question_groups                   │
│  4. update questions (loop theo id)          │
│  5. assert số row đã ghi == số row payload   │
│  6. nếu có correct_answer đổi:               │
│       for each attempt submitted:            │
│         snapshot total_score                 │
│         perform grade_attempt(id)            │
│         so sánh → đếm changed                │
│  7. so path cũ vs mới → orphaned_media       │
│ COMMIT                                       │
└──────────────────────────────────────────────┘
        │  { regraded, changed, orphaned_media }
        ▼
Edge Function xoá orphaned_media khỏi bucket
```

**Phát hiện "đáp án có đổi không"** — so trước khi update:
```sql
select exists (
  select 1 from jsonb_array_elements(payload->'questions') q
  join public.questions cur on cur.id = (q->>'id')::uuid
  where cur.correct_answer is distinct from (q->>'correct_answer')
) into v_answers_changed;
```
Đổi bất kỳ câu nào → chấm lại TOÀN BỘ attempt đã nộp của đề. `grade_attempt` tính lại cả bài, không tính lẻ từng câu — nên không có cách nào rẻ hơn, và cũng không cần.

**Đếm `changed`:**
```sql
for r in select id, total_score from public.exam_attempts
         where exam_id = v_exam_id and status = 'submitted' loop
  perform public.grade_attempt(r.id);
  v_regraded := v_regraded + 1;
  select total_score into v_new from public.exam_attempts where id = r.id;
  if v_new is distinct from r.total_score then v_changed := v_changed + 1; end if;
end loop;
```

## Related Code Files

**Tạo:**
- `supabase/migrations/20260805090000_edit_exam_group_function.sql`
- `supabase/tests/edit-exam-group.sql` — SQL test, mẫu: `supabase/tests/import-exam-atomicity.sql`

**Sửa:**
- `package.json` — thêm `test:edit-exam-group` + `test:edit-exam-group:remote`, và nối vào `verify:all` / `verify:all:remote`

**Đọc để tham chiếu (KHÔNG sửa):**
- `supabase/migrations/20260731130000_import_exam_assertions.sql` — mẫu assert số row
- `supabase/migrations/20260731100000_grade_attempt_function.sql` — hàm sẽ gọi
- `supabase/tests/schema-invariants.sql` — bất biến phải giữ nguyên

## Implementation Steps

1. Viết migration. Header comment giải thích: vì sao RPC (atomicity), vì sao chấm lại nằm trong, vì sao trả `orphaned_media` thay vì tự xoá.
2. Bốn cổng, đúng thứ tự. Message ASCII thuần, có TOKEN prefix.
3. Đọc `audio_url` / `image_url` cũ TRƯỚC khi update.
4. `update question_groups` — nhớ `passages` là JSONB array, `transcript` nullable.
5. Loop `update questions`. Assert `v_written = jsonb_array_length(payload->'questions')`.
6. Nhánh chấm lại như trên.
7. `orphaned_media` = path cũ nào không còn được tham chiếu (cũ ≠ mới và cũ không NULL).
8. `revoke all … from public, anon, authenticated` + `grant execute … to service_role`.
9. `npm run db:reset` → chạy SQL test.
10. `npm run test:schema` → allow-list vẫn đúng 1 hàm cho `authenticated`.

## Todo List

- [ ] Migration `20260805090000_edit_exam_group_function.sql`
- [ ] 4 cổng + message ASCII có TOKEN prefix
- [ ] Assert số row đã ghi (thiếu là bug âm thầm — mẫu ở `import_exam_assertions`)
- [ ] Nhánh chấm lại + đếm `regraded` / `changed`
- [ ] `orphaned_media`
- [ ] `revoke all` + `grant execute … to service_role`
- [ ] SQL test `supabase/tests/edit-exam-group.sql`
- [ ] `package.json`: `test:edit-exam-group` (+ `:remote`), nối vào `verify:all` (+ `:remote`)
- [ ] `npm run db:reset && npm run test:edit-exam-group && npm run test:schema`

## Success Criteria

SQL test phải xanh trên các case:

- [ ] Sửa `explanation` một câu → ghi đúng, `regraded = 0` (đáp án không đổi)
- [ ] Sửa `correct_answer` một câu trên đề có 3 attempt `submitted` → `regraded = 3`, `is_correct` trên `attempt_answers` đổi theo, `total_score` đổi theo
- [ ] **ĐỐI CHỨNG:** attempt `in_progress` KHÔNG bị chấm lại
- [ ] `teacher_id` của GV khác → `EDIT_NOT_OWNER`, không ghi gì
- [ ] `is_published = true` → `EDIT_PUBLISHED`, không ghi gì
- [ ] Gửi thừa 1 question id → `EDIT_QUESTION_SET_MISMATCH`, không ghi gì
- [ ] Gửi thiếu 1 question id → `EDIT_QUESTION_SET_MISMATCH`, không ghi gì
- [ ] Gửi question id của group KHÁC → từ chối, không ghi gì
- [ ] Thay `audio_url` → `orphaned_media` chứa đúng path cũ
- [ ] Xoá audio (`audio_url = null`, `audio_duration_seconds = null`) → OK; xoá lệch (chỉ 1 trong 2) → CHECK `question_groups_audio_needs_duration` từ chối
- [ ] Thêm `audio_url` cho group Part 6 → CHECK `question_groups_audio_listening_only` từ chối
- [ ] Part 2: `correct_answer = 'D'` → CHECK/constraint từ chối
- [ ] `npm run test:schema` vẫn xanh — `authenticated` vẫn chỉ EXECUTE được `exam_question_stats`
- [ ] **Kiểm chính harness:** chèn một kỳ vọng cố tình sai → suite phải FAIL, exit ≠ 0

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Quên assert số row → update 0 dòng mà báo thành công | Assert như `import_exam_assertions`; SQL test có case "id không tồn tại" |
| `raise` tiếng Việt → mất sạch error code | Test đọc `error.code`, không chỉ đọc message. HANDOFF §2 |
| `grade_attempt` ném giữa loop → rollback cả lượt sửa | Đúng chủ đích: sửa mà không chấm lại được thì thà không sửa. Ghi rõ ở comment |
| Chấm lại 30 attempt trong 1 transaction chậm | 30 attempt × 200 câu là vụn với Postgres. Nếu sau này lên hàng nghìn thì mới tách |

## Security Considerations

- `teacher_id` đến từ JWT ở tầng EF, **không bao giờ** từ body client. Hàm này chỉ tin tham số nó nhận — nên EF là chỗ phải đúng, và cổng 1 ở đây là lớp thứ hai.
- Hàm KHÔNG cấp EXECUTE cho `authenticated`. Cấp là NEVER #2 sụp: `authenticated` ghi thẳng được `questions`.
- Không dùng SECURITY DEFINER — không cần, và định nghĩa nó là mở thêm bề mặt.

## Next Steps

Phase 02 gọi hàm này. Bàn giao: chữ ký hàm, danh sách TOKEN lỗi, hình dạng `orphaned_media`.
