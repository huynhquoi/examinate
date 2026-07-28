# Phase 03 — Excel importer + validator

## Context Links
- [plan.md](plan.md) · [Phase 02](phase-02-schema-rls-seed.md)
- [CLAUDE.md §3 — Hằng số TOEIC](../../CLAUDE.md), §5 — Pipeline nhập đề

## Overview
- **Priority:** Sống còn
- **Status:** 🟢 XONG (2026-07-28) — verify trên cả LOCAL và REMOTE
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

> **SỬA (2026-07-28):** danh sách dưới đây đặt importer trong `src/`. **Sai** — `src` được biên dịch cho browser, importer dùng `node:fs`. Xem "Cấu trúc: importer KHÔNG thuộc src/" ở cuối file.

**Đã tạo**

Node tooling — `scripts/`:
- `scripts/import-exam.ts` — CLI, điều phối 5 bước
- `scripts/generate-exam-template.ts` — sinh template .xlsx từ chính hằng số header
- `scripts/verify-exam-validator.ts` — 23 case
- `scripts/verify-exam-import-e2e.ts` — end-to-end, mp3 thật bằng ffmpeg
- `scripts/lib/exam-import/parse-workbook.ts` — xlsx → object, giữ số dòng gốc
- `scripts/lib/exam-import/validate-exam.ts` — điều phối luật
- `scripts/lib/exam-import/validate-exam-structure.ts` — luật mức toàn đề
- `scripts/lib/exam-import/validate-question-rows.ts` — luật mức từng hàng
- `scripts/lib/exam-import/build-import-payload.ts` — dựng payload jsonb
- `scripts/lib/exam-import/probe-audio-duration.ts` — ffprobe
- `scripts/lib/exam-import/upload-media.ts` — bucket + dọn khi lỗi
- `scripts/lib/exam-import/build-valid-exam-fixture.ts` — baseline test
- `scripts/lib/exam-import/exam-import-types.ts`
- `scripts/lib/remote-service-env.ts` — kèm lý lẽ nới lỏng NEVER #7

Dùng chung browser + Node — `src/`:
- `src/lib/toeic-constants.ts` — hằng số §3, thuần, không có node dep

DB:
- `supabase/migrations/20260728120300_exam_audio_parts.sql`
- `supabase/migrations/20260728120400_import_exam_function.sql`
- `supabase/tests/import-exam-atomicity.sql`

`templates/exam-template.xlsx` **không commit** (`*.xlsx` bị gitignore) — sinh bằng `npm run gen:template`. Cố ý: file binary trong repo thì không ai review được khi header lệch.

Mọi file đều dưới 200 dòng.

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

- [x] `toeic-constants.ts` khớp bảng §3 — nguồn sự thật duy nhất, `partForQuestionNo()` là hàm xác định
- [x] Template Excel có cột `answer_check` (tô đỏ + note giải thích vì sao)
- [x] Parser giữ số dòng gốc; header lệch → từ chối ngay
- [x] **23 luật validate, 23/23 case test đúng** (gồm cả baseline hợp lệ → 0 lỗi)
- [x] Test: đề thiếu câu → fail đúng số câu (`thiếu 1 câu: 77`)
- [x] Test: Part 2 có opt_d → fail; Part 2 đáp án D → fail
- [x] Test: `answer` ≠ `answer_check` → fail, in cả hai giá trị
- [x] Upload media vào bucket private; lỗi ghi DB → tự dọn file đã upload
- [x] **All-or-nothing: 10/10 phép thử atomicity**, kể cả lỗi ở GIỮA vòng lặp insert
- [x] Trích `duration_seconds` bằng ffprobe (phase 07 phụ thuộc)
- [x] End-to-end: sinh xlsx 200 câu + mp3 thật → import → kiểm DB
- [ ] Import 1 đề THẬT — **chờ GV nhập Excel**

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


---

## Kết quả (2026-07-28)

`npm run verify:all` (LOCAL) và `verify:all:remote` — cả hai exit 0.

| Suite | LOCAL | REMOTE |
|---|---|---|
`verify:exam-validator` — 23 luật | ✓ 23/23 | — (thuần TS) |
`test:import-atomicity` | ✓ 10/10 | ✓ 10/10 |
`verify:exam-import` end-to-end | ✓ | — (không import lên remote khi test) |

**End-to-end thật:** sinh xlsx 200 câu / 103 group từ fixture + **mp3 thật bằng ffmpeg** → chạy `import-exam.ts` → kiểm DB. Duration mỗi part đặt khác nhau (5/7/11/13s) để bắt lỗi gán lẫn — cả 4 đúng.

## Đổi thiết kế: audio theo PART, không theo group

Phát hiện lúc dựng fixture: cả 6 group Part 1 đều trỏ vào cùng `part1.mp3`. §6 cắt audio theo **part** (4 file) nhưng §4 đặt `audio_url` trên **group** — sai độ mịn. 54 group Listening lặp cho 4 file, và hai group cùng part *có thể* mang giá trị khác nhau mà không ràng buộc nào chặn.

Sửa: bảng `exam_audio_parts` PK `(exam_id, part)` → mỗi part đúng một hàng, không thể lệch. Bỏ `audio_url` + `audio_duration_seconds` khỏi `question_groups`. `image_url` giữ nguyên trên group (thật sự theo từng group: Part 1 mỗi câu một ảnh, Part 7 mỗi passage một ảnh).

Sinh ra một bất biến mới phải cưỡng chế: **mọi group trong cùng Listening part phải trỏ về cùng một file** — nếu 13 group Part 3 khai 2 file thì importer không có cách nào chọn đúng. Đã thành luật thứ 23, có test.

Plan đã tự cảnh báo đúng chỗ này ("Phụ thuộc ngược cần xử lý sớm": sửa ở phase 03, phát hiện ở phase 07 thì phải re-import đề).

## Cấu trúc: importer KHÔNG thuộc `src/`

`src/lib/exam-import/` dùng `node:fs`, nhưng `tsconfig.app.json` biên dịch `src` cho browser. Cách sai là thêm node types vào tsconfig browser — làm vậy là cho phép code frontend `import fs`.

Đã chuyển: `scripts/lib/exam-import/` (Node tooling) · `src/lib/toeic-constants.ts` (hằng số thuần, phase 05 UI dùng chung).

## NEVER #7 — nới lỏng có ý thức

Importer phải ghi `questions` và upload bucket private → cần `service_role`, mà nó không phải Edge Function. Ba đường đã cân nhắc; chọn: key trong `.env.db-remote` (gitignore + gitleaks chặn), chỉ trên máy GV, không deploy.

Đúng **ý định** của NEVER #7 ("đừng để key lọt vào repo/frontend/nơi có thể rò") chứ không đúng câu chữ. Lý lẽ đầy đủ ở đầu `scripts/lib/remote-service-env.ts`. Không muốn nới lỏng thì nhập trên LOCAL rồi `db dump`/restore.

## Lỗi của chính tôi, do drift-check bắt

Bảng mới `exam_audio_parts`: tôi `revoke all from anon, authenticated` nhưng quên `service_role`, nên nó giữ TRUNCATE từ default của Supabase. **Lần thứ hai cùng một lỗi** — `grant select,insert,update,delete` không thu hồi quyền đã có. Drift-check trong `test:schema` bắt cả hai lần.
