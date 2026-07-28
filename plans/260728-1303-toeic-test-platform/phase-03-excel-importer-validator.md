# Phase 03 — Excel importer + validator

## Context Links
- [plan.md](plan.md) · [Phase 02](phase-02-schema-rls-seed.md)
- [CLAUDE.md §3 — Hằng số TOEIC](../../CLAUDE.md), §5 — Pipeline nhập đề

## Overview
- **Priority:** Sống còn
- **Status:** ⬜ pending
- **Effort:** L
- Đọc file Excel 2 sheet → validate toàn bộ → ghi DB trong một transaction all-or-nothing.

## Key Insights

- **v1 KHÔNG xây AI extract.** Nhập tay 1 đề vào Excel. Chỉ làm validator + importer. Chứng minh luồng thi chạy được trước, rồi mới tự động hoá phần tốn công.
- **Validator không bắt được lỗi sai đáp án.** Nó đếm được số câu, số group, format — nhưng một ô `answer` ghi B trong khi đúng là C thì nó im lặng. Đây là loại lỗi hỏng cả đề. Cách duy nhất: **nhập đáp án 2 lần độc lập rồi đối chiếu tự động.**
- All-or-nothing: fail thì không ghi gì cả. Import nửa vời để lại DB ở trạng thái rác khó dọn.
- `group_key` (G001...) chỉ là khoá tạm nối 2 sheet, không vào DB.

## Requirements

**Functional**
- Đọc `.xlsx` 2 sheet `Groups` + `Questions`
- Validate theo bảng hằng số CLAUDE.md §3
- Đối chiếu 2 cột đáp án nhập độc lập
- Upload media lên bucket private, gán `audio_url`/`image_url`
- Ghi DB trong transaction, fail → rollback sạch
- Báo lỗi kèm **số dòng Excel**, không phải id nội bộ

**Non-functional**
- Chạy được từ CLI (`npm run import -- exam.xlsx`) — không cần UI ở v1

## Architecture

```
exam.xlsx ──> parse ──> validate ──┬── FAIL ──> in danh sách lỗi kèm số dòng, THOÁT
                                   │
                                   └── PASS ──> upload media ──> BEGIN
                                                                   insert exams
                                                                   insert question_groups
                                                                   insert questions
                                                                 COMMIT
```

Validate chạy **trước** upload media. Upload rồi mới phát hiện thiếu câu = rác trong bucket.

## Related Code Files

**Tạo mới**
- `scripts/import-exam.ts` — entry point CLI
- `src/lib/exam-import/parse-workbook.ts` — xlsx → object
- `src/lib/exam-import/validate-exam.ts` — toàn bộ luật validate
- `src/lib/exam-import/toeic-constants.ts` — bảng hằng số §3, dùng chung
- `src/lib/exam-import/upload-media.ts`
- `src/lib/exam-import/write-exam.ts` — transaction
- `templates/exam-template.xlsx` — template rỗng cho GV điền

Giữ mỗi file dưới 200 dòng.

## Implementation Steps

1. `toeic-constants.ts` — mã hoá bảng §3 thành dữ liệu:
   ```ts
   export const PART_SPEC = {
     1: { from: 1,   to: 6,   count: 6,  options: 4, groups: 6,  perGroup: 1 },
     2: { from: 7,   to: 31,  count: 25, options: 3, groups: 25, perGroup: 1 },
     3: { from: 32,  to: 70,  count: 39, options: 4, groups: 13, perGroup: 3 },
     4: { from: 71,  to: 100, count: 30, options: 4, groups: 10, perGroup: 3 },
     5: { from: 101, to: 130, count: 30, options: 4, groups: 30, perGroup: 1 },
     6: { from: 131, to: 146, count: 16, options: 4, groups: 4,  perGroup: 4 },
     7: { from: 147, to: 200, count: 54, options: 4, groups: null, perGroup: null },
   } as const
   ```
   Part 7 số group thay đổi → `null`, chỉ kiểm tổng số câu.
2. Template Excel: 2 sheet đúng cột như CLAUDE.md §5, **thêm cột `answer_check`** ở sheet Questions — GV nhập đáp án lần 2 độc lập.
3. `parse-workbook.ts` — đọc bằng `xlsx`, giữ nguyên số dòng gốc để báo lỗi.
4. `validate-exam.ts` — các luật, mỗi luật trả `{row, message}`:
   - Số câu liên tục 1→200, không thiếu, không trùng
   - Số câu mỗi part khớp `PART_SPEC`
   - Số group mỗi part khớp `PART_SPEC` (bỏ qua part 7)
   - `answer` ∈ {A,B,C,D}; Part 2 → ∈ {A,B,C} và `opt_d` phải rỗng
   - Part 2 có `opt_d` không rỗng → lỗi
   - **`answer` ≠ `answer_check` → lỗi**, in cả 2 giá trị
   - Mọi `audio_file`/`image_file` tham chiếu đều tồn tại trên đĩa
   - Mọi `group_key` ở sheet Questions đều có ở sheet Groups
   - Part 1: mọi group phải có `image_file`
   - Part 1–4: mọi group phải có `audio_file`
5. `upload-media.ts` — upload vào bucket `exam-media`, path `{exam_id}/{filename}`.
6. `write-exam.ts` — một transaction. Dùng RPC plpgsql hoặc `supabase-js` với service_role + `BEGIN/COMMIT` qua raw SQL.
7. CLI in báo cáo: số câu/part, số group/part, so với kỳ vọng, ✓/✗ từng dòng.

## Todo List

- [ ] `toeic-constants.ts` khớp bảng §3
- [ ] Template Excel có cột `answer_check`
- [ ] Parser giữ số dòng gốc
- [ ] 10 luật validate, mỗi luật có unit test
- [ ] Test: đề thiếu 1 câu → fail đúng dòng
- [ ] Test: Part 2 có opt_d → fail
- [ ] Test: answer ≠ answer_check → fail, in cả 2
- [ ] Upload media vào bucket private
- [ ] Transaction rollback khi lỗi giữa chừng
- [ ] Import 1 đề thật thành công

## Success Criteria

- Import 1 đề thật: `SELECT count(*) FROM questions` = 200
- `SELECT part, count(*) FROM question_groups GROUP BY part` khớp §3
- Cố tình xoá 1 dòng khỏi Excel → import fail, DB không đổi một dòng nào
- Cố tình sửa 1 ô `answer_check` lệch → import fail, báo đúng số dòng
- Cố tình để `opt_d` cho câu Part 2 → import fail

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| **Sai đáp án, validator không bắt được** | Cột `answer_check` nhập độc lập lần 2, đối chiếu tự động. Đây là biện pháp chính, không phải tuỳ chọn |
| Transaction không thật sự atomic qua supabase-js | Viết hàm plpgsql nhận JSON, để Postgres tự lo transaction |
| Media upload xong rồi validate fail → rác bucket | Validate TRƯỚC upload |
| Part 7 số group thay đổi → validator quá nghiêm hoặc quá lỏng | Chỉ kiểm tổng 54 câu và tính liên tục, không kiểm số group |

## Security Considerations

- Script chạy bằng `service_role` key → **chỉ chạy local trên máy GV**, không deploy lên đâu cả.
- Key đọc từ biến môi trường lúc chạy, không hardcode, không commit.
- File `.xlsx` và media đã bị `.gitignore` chặn từ phase 01.

## Next Steps
→ [Phase 04 — Edge Function `start-attempt`](phase-04-start-attempt-edge-function.md)
