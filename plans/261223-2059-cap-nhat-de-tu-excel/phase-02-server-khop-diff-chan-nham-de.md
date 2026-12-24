# Phase 02 — Server: khớp cấu trúc, diff, chặn nhầm đề, action `xlsx-preview` / `xlsx-apply`

## Context Links
- [plan.md](plan.md) (trục chung) · [phase-01](phase-01-rpc-ghi-noi-dung.md) (hợp đồng RPC)
- Đường nhập hiện có, dùng lại phần parse: `supabase/functions/import-exam/read-workbook-action.ts` (trần 5 MB,
  `stripXlsxComments`, `parseWorkbook`, thông báo lỗi), `import-exam/summarise.ts` (dạng `issues`/`issuesText`)
- Edit hiện có: `supabase/functions/edit-exam/index.ts` (cổng auth + `ownsExam`, action trên query string),
  `save-group-action.ts` (map mã lỗi RPC → HTTP), `read-exam-action.ts` (đọc `dictation_template`),
  `validate-group-edit.ts`, `_shared/exam-payload.ts` (`fetchExamForReview`)
- Validator: `scripts/lib/exam-import/validate-exam.ts`, `validate-question-rows.ts` (`checkMedia`,
  `checkAudioUniquePerGroup`, `checkPassages`)
- Dictation: `src/lib/dictation/marked-text.ts` (`stripMarks`), `src/features/teacher/edit/components/dictation-template-field.tsx`
  (đang kiểm độ lệch mẫu so với transcript ngay trong component)
- Verify mẫu: `scripts/verify-import-exam-web.ts` (`toXlsx`, multipart), `scripts/verify-edit-exam.ts`,
  `scripts/verify-delete-exam.ts` (chèn attempt/dictation fixture)

## Overview
- Priority: P2. Status: done (code + verify xanh sau fix review; chưa commit). Effort: 6.5h. Phụ thuộc: 01.
- Tách phần đọc xlsx dùng chung. Thêm 4 module thuần (types / khớp / diff / guard) và 1 handler Deno. Thêm 2 action vào
  `edit-exam`. Thêm verify offline (đưa vào CI) và verify e2e. Tách helper độ lệch mẫu đục để dùng chung giữa server và UI.

## Key Insights
- **Không parse trong trình duyệt** (lệch với D1 → đã chỉnh): `exceljs` không có trong bundle, web import gửi file lên
  `import-exam?action=read`. Làm theo đúng khuôn đó → client chỉ gửi file, không cần thêm thư viện vào bundle.
- **Kích thước (đo 2026-12-23, file thật trong ~/Downloads, chỉ đọc):** xlsx ETS 2027 đã làm giàu nặng 175–181 KB. Tổng
  501K ký tự, trong đó giải thích chiếm 435K. ExcelJS (Node) parse mất 48 ms. Gửi multipart file ≤ 5 MB → không đụng giới
  hạn body nào (Supabase cũng không công bố trần body cho Edge Function). Payload RPC nội bộ cỡ ~1 MB khi đổi cả 200 giải
  thích. `import_exam` đã chạy payload ~300 KB trên prod; e2e kiểm ~1 MB ở local.
- **CPU 2 s/request:** parse ~50 ms, diff ~1.000 ô, SHA-256 → còn dư rất xa.
- **Validator:** dùng lại `validateExam` (đáp án hợp lệ theo part, `answer = answer_check`, Part 2 `opt_d` rỗng, đủ
  200 câu, số nhóm/part) với option MỚI `ignoreMediaColumns: true`. Option này bỏ `checkMedia` và
  `checkAudioUniquePerGroup`, và bỏ luật Part 6/7 "phải có passage hoặc image_file" trong `checkPassages`, vì luật đó dựa
  vào cột media. Luật này được kiểm lại ở bước khớp bằng `image_url` THẬT trong DB. Mặc định giữ nguyên → import không
  đổi hành vi. `validateGroupEdit` là tập con của `validateExam` → không gọi thêm.
- **Hai lớp so sánh, không trộn:**
  - *Diff* (quyết định ghi gì): so chính xác sau `trim` + `\r\n→\n`. Đổi dấu nháy cong vẫn là thay đổi thật và được ghi.
  - *Guard* (chặn nhầm đề): so sau chuẩn hoá mạnh (NFKC, chữ thường, bỏ mọi ký tự không phải chữ/số, gộp khoảng trắng).
    Đổi dấu câu/hoa thường/khoảng trắng KHÔNG tính.
- **Ngưỡng chặn nhầm đề = 10% số ô tiếng Anh khác.** Hiệu chỉnh: 21 cặp đề ETS khác nhau (2022 ×2, 2026 ×4, 2027 ×1),
  ~900 ô mỗi cặp → khác 99,0–100% (trùng ≤ 1%). Cùng một file → 0%. Dùng thật: chỉ đổi giải thích → 0 ô, sửa typo → vài ô
  (< 2%). Vậy 10% (~90 ô) gấp ~5 lần lần sửa typo lớn hợp lý, vẫn cách xa mức sai đề. Ngưỡng này cũng chặn file ghép nguyên
  Part 7 (~33% ô) hay Part 5 (~17%) của đề khác. Riêng ghép Part 6 (~10%) nằm ở biên — chấp nhận. Chặn cứng, không có nút
  bỏ qua (D5). Cần sửa > 10% thì sửa từng nhóm ở trang sửa đề.
- **Ô vân tay (fingerprint):** câu 32–200: `question_text`, `option_a..d` (Part 1/2 trống hoặc chỉ là câu mẫu cố định → bỏ).
  Mọi nhóm: `passages` (nối bằng `\n`) và `transcript` (transcript Part 1/2 khác nhau giữa các đề → giữ). Không tính
  `explanation` và `correct_answer`. Ô được so = ô có ít nhất một bên khác rỗng sau chuẩn hoá. Đây đúng là định nghĩa đã
  dùng để đo.
- **`dictation_template` không bao giờ ghi** (không có trong file). Khi transcript đổi, cùng cách `save-group` làm hôm
  nay (chỉ cảnh báo lệch, không chặn), cảnh báo được phân 4 loại:
  - không có mẫu GV → `auto`: ô đục tự động đổi theo transcript mới
  - có mẫu, vẫn khớp transcript mới → `template-kept`
  - có mẫu, không còn khớp → `template-drift`: học viên luyện nghe vẫn thấy bản cũ, GV phải sửa tay
  - transcript bị xoá trắng → `removed`: nhóm biến khỏi `/dictation` (`dictation-payload.ts` lọc `transcript not null`)
  Lịch sử dictation đọc từ snapshot `marked_text` → không bị ảnh hưởng.
- **Đổi đáp án:** không chấm lại (giống `edit_exam_group`). Preview trả số lượt luyện tập đã nộp của đề (một lệnh đếm
  `head`) để cảnh báo có con số cụ thể.
- **`diffHash`** = SHA-256 hex của JSON chuẩn tắc (sắp theo id) gồm các hàng sẽ ghi + giá trị cũ của chúng + `examId`. Bắt
  được: DB đổi sau lúc preview (kể cả hàng trước đó chưa đổi, nay mới thành khác), file khác, đề khác. `crypto.subtle` chạy
  cả trong Deno lẫn Node ≥ 19 → module thuần.
- `edit-exam/index.ts` hiện đọc `req.clone().json()` để lấy `examId` → với 2 action xlsx phải đọc `formData()`. Chọn nhánh
  theo TÊN action, không theo header.
- `edit-exam` sẽ import `npm:exceljs@4` → cold start của MỌI action edit-exam nặng hơn (import-exam đang chịu sẵn). Trang
  chỉ GV dùng → chấp nhận. Đo ở bước smoke phase 04.
- Module thuần KHÔNG được import `npm:`, để `tsx` (Node) import thẳng được (tiền lệ:
  `scripts/set-media-cors.ts` import `supabase/functions/_shared/media-s3-core.ts`).

## Requirements
**Hợp đồng HTTP** — `POST edit-exam?action=xlsx-preview|xlsx-apply`, `multipart/form-data`: `examId`, `file` (.xlsx),
`diffHash` (chỉ apply). Cổng chung: 401 thiếu phiên GV · 400 `examId` sai · 403 không phải chủ đề (trước mọi action).

| Kết quả | preview | apply |
|---|---|---|
| file > 5 MB | 413 `too_large` | 413 |
| không mở được / sai sheet, header | 400 `bad_file` (message như import) | 400 |
| validator báo lỗi | 200 `{ ok: false, stage: 'workbook', issueCount, issues, issuesText }` | 400 `invalid_workbook` |
| lệch cấu trúc | 200 `{ ok: false, stage: 'structure', … }` | 400 `structure_mismatch` |
| bị chặn nhầm đề | 200 `{ ok: true, guard.blocked: true, … }` | 422 `wrong_file` |
| không có gì đổi | 200 `{ ok: true, totals: 0/0 }` | 200 `{ ok: true, questionsUpdated: 0, groupsUpdated: 0 }` (không gọi RPC, xét TRƯỚC hash → bấm đúp vô hại) |
| `diffHash` lệch | — | 409 `stale_preview` |
| RPC lỗi | — | `EDIT_NOT_OWNER` 403 · `XLSX_TARGET_MISMATCH` 409 · `EDIT_BAD_PAYLOAD` 400 · khác 500 |
| thành công | 200 preview (dưới) | 200 `{ ok: true, questionsUpdated, groupsUpdated }` |

`issues` = `ValidationIssue[]` (`sheet`, `row`, `message`), cắt còn 80 dòng; `issuesText` dùng `formatIssues`. Cùng dạng với
import → UI tái dùng `ImportIssueList`.

```text
XlsxPreview = {
  ok: true, diffHash: string,
  guard: { comparedCells, changedCells, ratio, limit: 0.1, blocked },
  totals: { questions, groups },                     // số hàng sẽ ghi
  counts: { questionText, options, correctAnswer, explanation, passages, transcript: { changed, cleared } },
  explanationExamples: [{ questionNo, before, after }],                       // ≤ 3, theo question_no
  contentChanges: [{ label, field, before, after }], moreContentChanges: n,   // ≤ 120, không gồm explanation/answer/transcript
  answerChanges: [{ questionNo, before, after }],                              // đầy đủ
  transcriptChanges: [{ label, effect: 'auto'|'template-kept'|'template-drift'|'removed', before, after }],
  submittedAttempts: number                                                    // chỉ khi answerChanges.length > 0, còn lại 0
}
```
- `label`: "Câu 147" hoặc "Part 3 · câu 32–34". `field`: `question_text` | `option_a..d` | `passage_1..3`.
- `before`/`after` là ĐOẠN TRÍCH ≤ 240 ký tự quanh vị trí khác đầu tiên (`excerpt`), không trả nguyên văn → response nhỏ.
  Sửa typo trong passage dài vẫn nhìn ra.
- `cleared` = trường cũ có nội dung, mới rỗng (vd. ô giải thích bỏ trống → giải thích bị XOÁ).

**Quy tắc khớp (D2)** — chạy sau khi validator đã sạch (file tự nhất quán, đủ 200 câu, đúng số nhóm/part):
- Nhóm file `(part, order)` ↔ nhóm DB `(part, order_index)`. File có mà DB không → issue `Groups` dòng X. DB có mà file
  không → issue `(tổng thể)` "đề có nhóm Part P order O (câu a–b) nhưng file không có".
- Câu `question_no` ↔ câu DB. Nhóm của câu trong file (qua `group_key` → `(part, order)`) phải trùng nhóm DB của câu đó.
  Khác → issue `Questions` dòng X "câu N: file xếp vào Part P order O, đề xếp vào order O′".
- Part 6/7: sau khi gộp, nếu nhóm không có passage nào trong file VÀ DB `image_url` null → issue `Groups` dòng X.
- Có issue → không tính diff.

**Quy tắc diff (D3)** — mỗi câu: 7 trường; mỗi nhóm: `passages` (lọc ô rỗng ở cả hai bên rồi so từng phần tử) +
`transcript`. Hàng đổi → ghi TOÀN BỘ trường nội dung lấy từ FILE (đúng cách `buildImportPayload` dựng giá trị). Media,
`dictation_template`, `answer_check` không vào payload.

**Phi chức năng:** mọi file < 200 dòng. Log chỉ in mã/lỗi, KHÔNG in nội dung đề hay giải thích (nội dung sách, §12).
Message tiếng Việt.

## Architecture
```
GV ─FormData{examId,file[,diffHash]}─▶ edit-exam/index.ts ── auth (401) ─ ownsExam (403)
   └▶ xlsx-update-action.ts
        readExamXlsx(file)            [_shared/parse-exam-xlsx.ts: 5 MB, stripXlsxComments, parseWorkbook]  ─✗─▶ 413/400
        validateExam(wb,{media:null, ignoreMediaColumns:true})                                     ─✗─▶ stage 'workbook'
        loadExamContent: fetchExamForReview + dictation_template      (2 query .eq exam_id, ≤ 200 hàng)
        matchStructure(wb, db)        [xlsx-update-match.ts]                                       ─✗─▶ stage 'structure'
        planUpdate(pairs)             [xlsx-update-diff.ts]  → writes, counts, examples, warnings
        measureWrongFile(pairs)       [xlsx-update-guard.ts] → guard
        hashUpdatePlan(examId, plan)  → diffHash
      preview ─▶ 200 XlsxPreview (+ count practice_attempts đã nộp nếu đổi đáp án)
      apply   ─▶ blocked 422 → rỗng 200 (idempotent) → hash≠ 409 → rpc apply_exam_content_update ─▶ 200 / map lỗi
```

## Related Code Files
**Tạo**
- `supabase/functions/_shared/parse-exam-xlsx.ts` — `MAX_XLSX_BYTES`, `readExamXlsx(file) → { wb } | { error: Response }`.
  Chuyển nguyên logic + message từ `import-exam/read-workbook-action.ts`.
- `supabase/functions/edit-exam/xlsx-update-types.ts` — `DbGroup`, `DbQuestion`, `MatchedPairs`, `QuestionWrite`,
  `GroupWrite`, `UpdatePlan`, `XlsxPreview`
- `supabase/functions/edit-exam/xlsx-update-match.ts` — `matchStructure(wb, db)`
- `supabase/functions/edit-exam/xlsx-update-diff.ts` — `planUpdate(pairs)`, `excerpt(before, after, width)`,
  `hashUpdatePlan(examId, plan)`
- `supabase/functions/edit-exam/xlsx-update-guard.ts` — `WRONG_FILE_MAX_CHANGED_RATIO = 0.1`, `guardNormalize`,
  `measureWrongFile(pairs)`
- `supabase/functions/edit-exam/xlsx-update-action.ts` — `handleXlsxUpdate(req, admin, teacherId, examId, apply)`
- `scripts/lib/exam-import/fixture-to-xlsx.ts` — `fixtureToXlsx(fx)`, tách từ `toXlsx` trong `verify-import-exam-web.ts`
- `scripts/verify-xlsx-update-logic.ts` — verify offline (module thuần)
- `scripts/verify-edit-exam-xlsx-update.ts` — verify e2e qua `functions serve`

**Sửa**
- `supabase/functions/edit-exam/index.ts` — `ACTIONS` thêm `xlsx-preview`, `xlsx-apply`; với 2 action này lấy `examId`
  từ `req.clone().formData()`, còn lại giữ `json()`; route sang `handleXlsxUpdate`
- `supabase/functions/edit-exam/read-exam-action.ts` — export `fetchTemplateByGroup(admin, examId)` (chính query đang có)
  để action mới dùng lại
- `supabase/functions/import-exam/read-workbook-action.ts` — dùng `readExamXlsx`; giữ phần `mediaNames` + summarise
- `scripts/lib/exam-import/validate-exam.ts` — `ValidateOptions.ignoreMediaColumns?: boolean`
- `scripts/lib/exam-import/validate-question-rows.ts` — `checkPassages(groups, { requireContentForReading })`, mặc định
  `true`
- `src/lib/dictation/marked-text.ts` — `templateMatchesTranscript(template, transcript)` (= so `collapse(stripMarks(t))`
  với `collapse(transcript)`, chuyển từ component sang)
- `src/features/teacher/edit/components/dictation-template-field.tsx` — dùng helper trên, hành vi không đổi
- `scripts/verify-import-exam-web.ts` — dùng `fixtureToXlsx`
- `scripts/verify-exam-validator.ts` — case `ignoreMediaColumns`
- `package.json` — `verify:xlsx-update-logic` (vào `verify:offline` + `verify:all`), `verify:edit-exam-xlsx` (vào
  `verify:all`, ngay sau `verify:edit-exam`)

## Implementation Steps
1. **Parse dùng chung:** tạo `_shared/parse-exam-xlsx.ts`, cho `import-exam` dùng. Chạy `npm run verify:import-exam-web`
   → xanh trước khi đi tiếp (chốt hồi quy sớm).
2. **Validator:** thêm `ignoreMediaColumns`. Thêm case vào `verify-exam-validator.ts`: để trống `audio_file` Part 3 → mặc
   định báo lỗi, ignore → sạch; nhóm Part 7 không passage, không image_file → mặc định lỗi, ignore → sạch.
   `npm run verify:exam-validator`.
3. **Helper mẫu đục:** `templateMatchesTranscript` vào `marked-text.ts`, component gọi helper. `npm run verify:dictation-blanks`
   + `npm run typecheck`.
4. **Module thuần** (types → match → guard → diff). `sameText = (a ?? '').replace(/\r\n/g,'\n').trim() === …`.
   `excerpt`: tìm chỉ số khác đầu tiên, lấy cửa sổ quanh đó, thêm `…` ở hai đầu khi bị cắt. Comment một dòng tiếng Anh tại
   hằng số ngưỡng (vì sao 0.1) và tại chỗ guard tách khỏi diff.
5. **Verify offline** `scripts/verify-xlsx-update-logic.ts` (dựng DB giả từ `buildValidExamFixture()` → id giả ổn định).
   Các case:
   - file = DB → 0 hàng ghi, guard 0, hash ổn định qua 2 lần gọi
   - 200 giải thích dài (~2.500 ký tự tiếng Việt giả) → 200 câu ghi, `counts.explanation.changed = 200`, guard 0, không có
     cảnh báo
   - giải thích để trống → `cleared`; khác biệt chỉ ở khoảng trắng/CRLF → 0 hàng
   - 50 ô đổi dấu nháy cong + hoa thường → có ghi, nhưng guard `changedCells = 0`
   - đổi đáp án → `answerChanges` đúng trước/sau
   - transcript: không có mẫu → `auto`; mẫu khớp → `template-kept`; mẫu lệch → `template-drift`; xoá trắng → `removed`
   - thay mọi ô tiếng Anh → `blocked`. Biên: đúng `floor(0.1 × compared)` ô → không chặn; thêm 1 ô → chặn
   - cấu trúc: chuyển câu 148 sang nhóm Part 7 kề bên (vẫn qua validator) → issue `Questions` đúng dòng; tăng order cả
     Part 5 → issue `Groups`; DB có nhóm mà file không → `(tổng thể)`
   - Part 7 không passage: DB có `image_url` → OK; không có → issue `Groups`
   - `diffHash` đổi khi một giá trị cũ trong DB đổi, dù cùng một file
   - `excerpt` với typo giữa đoạn 2.000 ký tự → cửa sổ chứa chỗ khác
   - harness tự kiểm (`harnessCountsFailures`)
6. **Handler + index.** Map lỗi RPC theo khuôn `ERRORS` của `save-group-action.ts`. Với preview: chỉ đếm
   `practice_attempts` (`select('id', { count: 'exact', head: true }).eq('exam_id').not('submitted_at','is',null)`) khi có
   đổi đáp án. `deno check supabase/functions/edit-exam/index.ts supabase/functions/import-exam/index.ts`, rồi `deno lint`
   2 thư mục.
7. **Verify e2e** `scripts/verify-edit-exam-xlsx-update.ts` (cần `npx supabase functions serve`). Dựng: GV
   `gv@examinate.local` → `admin.rpc('import_exam', …)` với `buildImportPayload(fixture)` (media path giả `${examId}/…`,
   duration giả); 1 học sinh placeholder + 1 lượt đã nộp + 3 câu trả lời + 1 lượt dictation + `dictation_template` trên 1
   nhóm Part 3 (khuôn `verify-delete-exam.ts`); chụp checksum các hàng lượt làm. Các case:
   - không token → 401; GV `test@gmail.com` → 403 (preview lẫn apply)
   - file y DB → totals 0
   - 200 giải thích dài (payload RPC ~1 MB) → preview đúng số; apply với `diffHash` → 200, 200 câu; DB đổi; checksum lượt
     làm KHÔNG đổi
   - apply lại cùng file + hash cũ → 200 `0/0` (không còn gì để ghi, bấm đúp vô hại)
   - preview → admin sửa 1 giải thích trong DB → apply với hash cũ → 409 `stale_preview`; DB giữ bản admin vừa sửa
   - file đề khác (đổi mọi ô tiếng Anh) → `guard.blocked`; apply → 422; DB không đổi
   - lệch cấu trúc → `stage: 'structure'` có số dòng; `answer ≠ answer_check` → `stage: 'workbook'`
   - file rác → 400 `bad_file`; file > 5 MB → 413
   - đổi đáp án 1 câu đã được trả lời → `answerChanges` + `submittedAttempts ≥ 1`; apply → `is_correct` giữ nguyên
   - đổi transcript nhóm có mẫu → `template-drift`; sau apply `dictation_template` y nguyên
   - cột media để trống trong file → vẫn OK; `audio_url`/`image_url` trong DB không đổi
   - dọn: xoá attempt/dictation trước rồi `cleanupExam`
8. `package.json`. Chạy `verify:xlsx-update-logic`, `verify:edit-exam-xlsx`, `verify:edit-exam` (index đổi),
   `verify:import-exam-web`, `npm run typecheck && npm run lint`.
9. Commit tách: `refactor: dùng chung bước đọc file xlsx đề`, `feat: xem trước và ghi nội dung đề từ excel`,
   `test: verify cập nhật đề từ excel`. KHÔNG trailer `Co-Authored-By`.

## Todo List
- [x] `_shared/parse-exam-xlsx.ts` + import-exam dùng lại (`verify:import-exam-web` xanh)
- [x] `validateExam` `ignoreMediaColumns` + case trong `verify-exam-validator.ts`
- [x] `templateMatchesTranscript` + component dùng lại
- [x] 4 module thuần: types / match / guard / diff
- [x] `verify-xlsx-update-logic.ts` (offline, vào CI)
- [x] `xlsx-update-action.ts` + index (multipart) + `fetchTemplateByGroup`
- [x] `fixture-to-xlsx.ts` + `verify-edit-exam-xlsx-update.ts`
- [x] `package.json` scripts, `typecheck`/`lint` (0 lỗi)
- [x] `deno check` (3 entry) + `deno lint` (16 file) cho `edit-exam`, `import-exam`, `_shared` (sạch sau fix review)

## Success Criteria
- `npm run verify:offline` xanh, đã gồm `verify:xlsx-update-logic` (CI chạy).
- Khi `functions serve` đang chạy: `verify:edit-exam-xlsx`, `verify:edit-exam`, `verify:import-exam-web` xanh.
- `deno check` + `deno lint` sạch cho `edit-exam`, `import-exam`, `_shared`. `npm run typecheck && npm run lint` sạch.
- `grep -rn "dictation_template\|audio_url\|image_url" supabase/functions/edit-exam/xlsx-update-*.ts` chỉ khớp chỗ ĐỌC
  (match/cảnh báo), không có trong payload RPC.
- Mọi file mới < 200 dòng.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| Chuẩn hoá diff lệch với cách import đã ghi → file gốc báo "đổi" hàng loạt | TB / TB | Lấy giá trị đúng như `buildImportPayload`; case "file = DB → 0"; smoke prod phase 04 nạp file gốc phải ra 0 |
| File làm giàu dựng từ bản gốc CHƯA sửa typo → ghi đè ngược bản GV đã sửa tay | TB / TB | Mọi thay đổi ngoài giải thích được liệt kê đầy đủ, kèm đoạn trích, ở preview. Hoàn tác = nạp lại file trước đó |
| Ngưỡng 10% chặn nhầm lần sửa hợp lệ lớn | Thấp / Thấp | Hiệu chỉnh bằng dữ liệu thật; message chỉ đường sửa từng nhóm |
| Refactor parse làm hỏng import web | Thấp / Cao | Bước 1 chạy `verify:import-exam-web` trước khi làm tiếp; message giữ nguyên chữ |
| Thêm `exceljs` làm cold start `edit-exam` chậm | TB / Thấp | Chỉ GV dùng; đo ở smoke. Dự phòng: dynamic import trong handler (kiểm bundler Supabase hỗ trợ trước) |
| Payload RPC ~1 MB bị chặn trên hosted | Thấp / TB | e2e local ~1 MB; smoke prod với 1 đề thật trước khi chạy cả loạt |
| Đọc `formData()` hai lần (clone) | Thấp / Thấp | ≤ 5 MB, mem 256 MB; e2e phủ |

## Security Considerations
- Cổng như mọi action edit-exam: JWT GV (401) → `ownsExam` (403) trước khi đọc file. RPC kiểm chủ đề thêm lần nữa (D6).
- Server tự parse file → không tin cấu trúc/nội dung client đã parse. `diffHash` không phải bí mật, chỉ dùng chống ghi
  mù; quyền vẫn nằm ở JWT + chủ đề.
- NEVER #2: nội dung đề chỉ đọc bằng `service_role` trong function có cổng. Response preview chỉ trả đoạn trích ≤ 240 ký
  tự, và chỉ cho chủ đề.
- NEVER #4: fixture verify dùng chữ giả; file ETS thật không vào repo (đo hiệu chỉnh chạy ngoài repo, chỉ đọc).
- Không log nội dung; trần 5 MB chống file nặng.

## Rollback
- Code: revert commit; redeploy `edit-exam` + `import-exam` bản trước. Không đổi schema ở phase này.
- Dữ liệu: mỗi lần apply là ghi đè. Hoàn tác = nạp lại file trước đó (vd. gói nhập gốc) bằng chính tính năng này. Trước
  lần chạy hàng loạt đầu tiên trên prod: `pg_dump` 2 bảng (phase 04).

## Next Steps
- Phase 03 dựng UI theo đúng hợp đồng `XlsxPreview` ở trên (bản type phía client là bản sao, theo tiền lệ
  `import-types.ts`).

## Kết quả
- Xong 2026-12-23. `verify:xlsx-update-logic` (offline, trong `verify:offline` + `verify:all`), `verify:edit-exam-xlsx` (trong
  `verify:all` sau `verify:edit-exam`), `verify:import-exam-web`, `verify:edit-exam`, `verify:exam-validator`,
  `test:xlsx-update`, `typecheck`, `lint` (0 lỗi), `deno check` + `deno lint` đều xanh.
- Lệch nhỏ so với phase: `counts.explanation` cũng có `{changed, cleared}` (như transcript); thêm `xlsx-update-text.ts`
  (excerpt/normalize/hash) để giữ file < 200 dòng, `diff.ts` re-export `excerpt`/`hashUpdatePlan`; thêm
  `scripts/lib/xlsx-update-e2e-helpers.ts`; `verify-xlsx-update-logic.ts` 230 dòng (script verify, như các verify khác).
- Sau review (8/10, 0 critical, 3 important đã sửa): thêm 413 sớm khi `Content-Length` > 5 MB trong `edit-exam/index.ts`;
  TOCTOU xem phase 01. Chạy lại sau fix, đều xanh: typecheck, lint, `verify:offline`, `verify:xlsx-update-logic`,
  `verify:edit-exam-xlsx`, `verify:edit-exam`.
- Sau fix: `deno check` + `deno lint` sạch; `verify:all` local xanh (2037 PASS), gồm `verify:import-exam-web`.
- Caveat (không phải lỗi, không chặn): 413 sớm khi `Content-Length` giả > 5 MB trong `edit-exam/index.ts` KHÔNG verify được local (edge runtime đệm body trước handler); test đã revert. Chốt thực thi là trần 5 MB.
- Nợ có sẵn, không do thay đổi này: `bad_file` lộ nguyên văn lỗi thư viện tiếng Anh (`_shared/parse-exam-xlsx.ts`, chỗ gắn
  `msg(err)`). Thấy khi nạp file text đổi đuôi `.xlsx`. Đề xuất: fallback tiếng Việt, chi tiết chỉ vào log server.
