# Phase 09 — Trang kết quả + xem lại bài

## Context Links
- [plan.md](plan.md) · [Phase 06](phase-06-submit-grading-and-cron.md) · [Phase 08](phase-08-teacher-students-and-tokens.md)
- [CLAUDE.md §8 — Xem lại sau khi nộp](../../CLAUDE.md)

## Overview
- **Priority:** Trung bình
- **Status:** 🟢 xong
- **Effort:** M
- Nơi duy nhất trong hệ thống `correct_answer` được phép đi ra client — và chỉ khi GV mở khoá.

## Key Insights

- **Hai mức hiển thị, không phải một.** Nộp xong thấy điểm ngay. Đáp án/transcript/giải thích chỉ khi `review_unlocked_at` khác NULL.
- **Cờ ở `exam_attempts`, không ở `exams`.** Cờ trên `exams` là bẫy: dùng lại đề cho lớp sau mà quên tắt là lộ đáp án ngay từ câu đầu.
- GV mở review **sau khi cả lớp đã nộp**. Mở ngay thì em nộp sớm có đáp án đầy đủ trong tay khi lớp còn đang thi.
- `transcript` nằm ở `question_groups` — cũng chỉ lộ khi review mở.
- `is_correct` đã ghi sẵn lúc chấm (phase 06) → trang xem lại chỉ cần 1 join, không tính lại.

## Requirements

**Functional**

Trang HS (`/t/:token` khi status = `submitted`):
- Luôn thấy: điểm scaled Listening / Reading / tổng, số câu đúng mỗi part
- Chỉ khi `review_unlocked_at` khác NULL: đáp án đúng, đáp án đã chọn, giải thích, transcript

Trang GV:
- Bảng điểm cả lớp, sắp xếp được, xuất CSV
- Nút "Mở xem lại" — bulk update `review_unlocked_at` cho các attempt đã chọn
- Xem chi tiết bài của một HS
- Thống kê: câu nào cả lớp sai nhiều nhất

**Non-functional**
- Khi review chưa mở, response **không chứa** `correct_answer` ở bất kỳ đâu

## Architecture

```
GET result (Edge Function get-result)
  │
  ├─ status ≠ 'submitted' → 403
  │
  ├─ LUÔN trả: scaled_*, total_score, raw_*, breakdown theo part
  │
  └─ review_unlocked_at IS NULL ?
         ├─ YES → dừng ở đây. Payload KHÔNG có correct_answer/explanation/transcript
         └─ NO  → thêm: correct_answer, explanation, transcript, selected, is_correct
```

Nhánh rẽ nằm **ở server**, không ở client. Trả hết rồi để React ẩn đi = lộ trong DevTools.

## Related Code Files

**Tạo mới**
- `supabase/functions/get-result/index.ts`
- `src/routes/result.tsx` — trang HS
- `src/routes/teacher/results.tsx` — bảng điểm cả lớp
- `src/routes/teacher/result-detail.tsx` — chi tiết 1 HS
- `src/features/result/components/score-summary.tsx`
- `src/features/result/components/part-breakdown.tsx`
- `src/features/result/components/answer-review.tsx`
- `src/features/teacher/components/unlock-review-button.tsx`
- `src/features/teacher/export-results-csv.ts`

Giữ mỗi file dưới 200 dòng.

## Implementation Steps

1. `get-result` Edge Function — hai nhánh payload như sơ đồ trên. Tái dùng `SAFE_QUESTION_COLUMNS` (phase 04) cho nhánh khoá; nhánh mở dùng danh sách cột riêng, tường minh.
2. `score-summary.tsx` — điểm scaled từng section + tổng, thang 10–990.
3. `part-breakdown.tsx` — số câu đúng / tổng mỗi part 1–7.
4. `answer-review.tsx` — chỉ render khi payload có dữ liệu review. Hiển thị: câu hỏi, các option, đáp án HS chọn, đáp án đúng, giải thích, transcript của group.
5. `unlock-review-button.tsx` — GV chọn attempt (hoặc "tất cả của đề này") → `UPDATE exam_attempts SET review_unlocked_at = now() WHERE id = ANY(...)`. **Xác nhận trước**, kèm cảnh báo "chỉ mở sau khi cả lớp đã nộp".
6. `results.tsx` — bảng điểm, sort theo tổng điểm, hiển thị ai chưa nộp.
7. `export-results-csv.ts` — CSV: tên, mã HS, raw L, raw R, scaled L, scaled R, tổng, thời gian nộp.
8. Thống kê câu sai nhiều: `SELECT question_no, count(*) FILTER (WHERE is_correct = false) FROM ... GROUP BY question_no ORDER BY 2 DESC LIMIT 20`.

## Todo List

- [x] `get-result` rẽ nhánh ở SERVER, không ở client
- [x] Nhánh khoá: grep payload không có `correct_answer`
- [x] Nhánh mở: có đủ đáp án + giải thích + transcript
- [x] Trang HS hiển thị điểm ngay sau nộp
- [x] Nút mở review bulk, có xác nhận + cảnh báo
- [x] Bảng điểm cả lớp + sort
- [x] Export CSV
- [x] Thống kê câu sai nhiều nhất
- [x] Xoá localStorage của attempt sau khi vào trang kết quả

## Success Criteria

- Attempt `submitted` nhưng `review_unlocked_at` NULL → `curl get-result | grep -c correct_answer` = **0**
- Cùng attempt sau khi GV mở → grep > 0, và giải thích/transcript hiển thị đúng
- Attempt `in_progress` gọi `get-result` → 403, không lộ điểm
- Mở review cho lớp A không ảnh hưởng attempt của lớp B trên cùng đề
- CSV mở bằng Excel không lỗi encoding tiếng Việt (UTF-8 BOM)
- Tổng điểm nằm trong 10–990, mỗi section 5–495

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| **Trả hết rồi ẩn ở client** | Rẽ nhánh ở server. Test grep là success criteria, không phải gợi ý |
| GV bấm mở review khi lớp còn đang thi | Dialog xác nhận nêu rõ hậu quả + hiển thị số HS chưa nộp |
| Mở nhầm toàn bộ attempt của mọi đề | Nút mở luôn gắn với một đề cụ thể, không có "mở tất cả" toàn hệ thống |
| CSV lỗi font tiếng Việt | UTF-8 BOM |

## Security Considerations

- Đây là lối thoát duy nhất của `correct_answer`. Mọi thay đổi ở `get-result` phải review kỹ hơn code khác.
- Thêm `get-result` (nhánh khoá) vào `verify-no-answer-leak.ts` của phase 04 — cùng một bộ test, hai endpoint.
- Sau kỳ thi: `is_published = false` trên `exams`, signed URL cũ tự chết theo TTL (CLAUDE.md §9).

---

## Kết quả thực tế (2026-07-31)

Đã làm đúng phạm vi trên. Bốn thứ **lệch khỏi kế hoạch**:

**1. KHÔNG có `result-detail.tsx` cho GV.** Kế hoạch có "xem chi tiết bài của một HS",
nhưng sau khi mở review thì đường xem chi tiết đã tồn tại: GV mở chính link của em đó
(`/t/<token>`), và `get-result` trả đủ đáp án + giải thích + transcript. Thêm một trang
GV riêng nghĩa là thêm một đường thứ hai cho `correct_answer` đi ra — chính cái mà §8
muốn thu về một cửa. Không đáng đổi.

**2. Bảng điểm KHÔNG qua Edge Function.** Điểm là cột trên `exam_attempts` và RLS đã
cho GV đọc, nên `useAttempts` (phase 08) chỉ cần thêm cột. Một query thứ hai cho cùng
dữ liệu là hai nguồn sự thật.

**3. Thống kê đi qua RPC `exam_question_stats`, và nó là hàm ĐẦU TIÊN `authenticated`
được EXECUTE.** Nó cần `questions` + `attempt_answers` (deny-all — NEVER #2) nên phải
SECURITY DEFINER, và nó tự kiểm `exams.created_by = auth.uid()` ngay dòng đầu. Hệ quả:
bất biến trong `schema-invariants.sql` đổi từ "authenticated không EXECUTE được hàm
nào" sang ALLOW-LIST đúng một hàm này. Allow-list vẫn bắt được drift và nói rõ cái gì
được phép. Output chỉ có `question_no`, `part` và ba con số — không đáp án, không nội
dung câu hỏi, nên bảng này không bị §8 chi phối.

**4. `assertNoSecretsInPayload` tách sang `_shared/assert-no-secrets.ts`.**
`exam-payload.ts` vượt 200 dòng khi thêm danh sách cột review. Hai DANH SÁCH CỘT vẫn ở
cạnh nhau trong `exam-payload.ts` — đó là cặp cần soi chung; còn lưới an toàn cuối là
mối quan tâm khác và giờ dùng bởi cả hai đường (đang thi + nhánh khoá của kết quả).

### Đã kiểm

| Cách kiểm | Kết quả |
|---|---|
| `verify:get-result` | 41 phép thử. Chưa nộp → 403 không lộ điểm · nhánh khoá sạch cả KHOÁ lẫn GIÁ TRỊ bí mật · nhánh mở đủ đáp án/giải thích/transcript · mở cho attempt này KHÔNG ảnh hưởng attempt khác cùng đề |
| Chứng minh guard | Bỏ điều kiện `review_unlocked_at` → 8 phép thử FAIL ngay |
| `test:question-stats` | 16/16. GV B gọi trên đề của A → 42501 · anon không EXECUTE được · chỉ đếm attempt đã nộp · kiểu trả về không có `correct_answer`/`question_text` |
| `verify:results-csv` | BOM đúng 3 byte · escape RFC 4180 · ô rỗng không in "null" · 30 dòng đủ 10 cột |
| Browser thật (43 phép thử) | Nộp → điểm + breakdown · DOM **và network** đều không có đáp án khi khoá · GV mở (hộp xác nhận nói số em chưa nộp) → HS F5 thấy đáp án + transcript · CSV Blob bắt đầu bằng `EF BB BF` |
| `verify:all` | 31 suite, exit 0 |

**Một chỗ tự lừa mình đã bắt được:** `Blob.text()` giải mã UTF-8 và **bỏ luôn BOM** theo
spec, nên phép kiểm "CSV có BOM" đọc bằng `.text()` sẽ luôn FAIL dù BOM có thật. Phải
đọc `arrayBuffer()` và so 3 byte đầu.

## Next Steps

Xong phase này là hoàn tất v1. Việc tiếp theo (ngoài phạm vi plan này):
- Pipeline AI extract để nhập đề tự động (CLAUDE.md §5, hoãn ở v1)
- Ngân hàng câu hỏi tự soạn + random hoá đề (CLAUDE.md §12)
