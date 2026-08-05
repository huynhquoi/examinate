# Review: trang sửa đề + rà soát dự án

Ngày: 2026-08-05 · Phạm vi: commit `fbb8d15`, `a9124eb` (plan 260805-0859) + rà soát diện rộng
Kết quả: **1 Critical, 1 Important, 3 Minor đã sửa** · 5 Minor ghi nhận, chưa sửa
Sau sửa: `verify:all` 41 suite exit 0 · 1092 phép thử PASS

---

## Critical — MẤT DỮ LIỆU ÂM THẦM (đã sửa · `989e510`)

`use-exam-editor.ts` — `onSuccess` của mutation lưu đọc **lại** `drafts.get(groupId)` thay vì
dùng bản đã thực sự gửi đi.

**Chuỗi hỏng:**
1. GV sửa → nháp D1. Bấm Lưu → gửi D1.
2. Request đang bay, GV gõ tiếp → nháp thành D2.
3. Response về. `onSuccess` đọc `drafts` (giờ là D2), ghi **D2** vào cache như "bản gốc đã lưu",
   rồi xoá nháp.
4. Nhóm hiện **SẠCH**, nút Lưu **tắt**, lưới báo *"không có thay đổi chưa lưu"*.
5. D2 chưa từng lên server. F5 là mất, không một dấu hiệu nào.

**Bằng chứng** (browser thật, hoãn `action=save-group` 3s rồi gõ tiếp):

```
DB sau        : "PASS1-1785901188646"
O dang hien   : "PASS1-1785901188646--GO-THEM"
Nut Luu       : TAT (coi la sach)
Luoi noi sach : true
```

Typecheck, lint và cả 41 suite đều XANH với bug này.

**Sửa:** `mutationFn` trả về đúng object nó gửi (`sent`); `onSuccess` chỉ dùng object đó; chỉ xoá
nháp khi `prev.get(groupId) === sent`. Gõ tiếp → tham chiếu khác → giữ nháp, nhóm vẫn "chưa lưu".

**Chặn tái phát:** guard ĐỌC SOURCE trong `verify:edit-dirty-state`. Guard đã được kiểm bằng cách
tái dựng bản lỗi (phải FAIL — 2/2 đỏ) rồi khôi phục (phải XANH).

Kịch bản đua chạy lại sau khi sửa: `Nut Luu: BAT (con ban)` — đúng.

---

## Important — nhánh phòng thủ nói dối (đã sửa)

`regrade_exam_answers` trả `regraded` = số bài đã nộp, nhưng UPDATE **bỏ qua** bài thiếu dòng quy
đổi (`exists` guard, có chủ đích để không ghi NULL đè điểm cũ). GV thấy *"đã chấm lại 30 bài"*
trong khi mới chạm 25 — im lặng đúng chỗ không được im lặng.

**Sửa:** `get diagnostics ... row_count` cho số thật, trả thêm `skipped`, trang GV hiện cảnh báo đỏ
khi `skipped > 0`. Thêm 5 phép thử SQL cho nhánh này (xoá dòng quy đổi → `skipped=1`, `regraded=0`,
điểm cũ giữ nguyên; nạp lại → đối chứng).

---

## Minor đã sửa

| # | Chỗ | Việc |
|---|---|---|
| 1 | `edit-api.ts`, `unwrap-function-response.ts` | `EXAM_PUBLISHED` / `isExamPublishedError` không nơi nào dùng; kéo theo trường `code` trên `EdgeFunctionError` sinh ra chỉ để phục vụ chúng. Xoá cả ba (YAGNI) |
| 2 | `group-media-panel.tsx` | Sau khi LƯU media, panel vẫn giục *"bấm Lưu để áp dụng"* → GV tưởng chưa lưu được. Giờ phân biệt bẩn/sạch: *"Đã lưu — tải lại trang để nghe thử"* |
| 3 | `HANDOFF.md` | *"Deploy Edge Function (6 function)"* → thực tế **9** (10 thư mục trừ `dev-skip-listening`). Số suite 39→41, offline 13→15 |

---

## Ghi nhận, CHƯA sửa

| # | Vấn đề | Vì sao để lại |
|---|---|---|
| 1 | `validate-group-edit.ts` suy ra `part` từ `question_no` **do client gửi**. Payload dựng tay có thể khai `question_no: 7` (Part 2 → bỏ qua phép kiểm option rỗng) cho một câu thật ra là 101 → lưu được câu Part 5 có ô lựa chọn trống | Kẻ tấn công duy nhất là chính GV, trên đề của chính mình. DB vẫn bảo đảm ô ĐÁP ÁN không rỗng (`questions_answer_points_to_real_option`). Sửa đúng là dời phép kiểm vào RPC nơi biết `part` thật — đáng làm nếu sau này có nhiều GV |
| 2 | Part 2 gửi `option_d` có nội dung kèm đáp án A/B/C → CHECK của DB chặn → EF trả **500** thay vì 400 | UI không dựng được payload đó (ô D không render ở Part 2). Chỉ là mã lỗi xấu, không phải lỗ hổng |
| 3 | Không có khoá lạc quan: hai tab cùng sửa một nhóm → tab lưu sau đè tab trước, im lặng | Dự án một GV. Thêm version/etag là chi phí thật cho rủi ro chưa từng xảy ra |
| 4 | Banner *"Đã chấm lại N bài"* nằm lại vĩnh viễn tới khi rời trang | Thẩm mỹ |
| 5 | Thay media xong phải F5 mới nghe/xem được file mới (server chỉ ký signed URL ở lần tải trang sau) | Sửa đúng là refetch sau khi lưu, nhưng refetch sẽ ném mất bản nháp của các nhóm khác đang sửa dở. Giờ ít nhất dòng chữ đã nói thật |

---

## Rà soát diện rộng — không phát hiện thêm

- `verify:no-answer-leak`, `verify:student-bundle`, `verify:rls`, `verify:lockdown`, `test:schema`
  (25 bất biến), `test:rls-teacher` (17 policy) — tất cả xanh sau thay đổi
- `edit-exam` **không** có entry trong `config.toml` → giữ mặc định `verify_jwt = true`. Đúng
- Allow-list EXECUTE của `authenticated` vẫn đúng 1 hàm (`exam_question_stats`); hai hàm mới chỉ cấp
  `service_role`
- Storage vẫn không có policy nào cho `authenticated` — mọi đường media đi qua Edge Function
- Không có `TODO` / `FIXME` / test bị `skip` trong `src/`, `supabase/functions/`, `scripts/`
- CI chạy `typecheck` + `lint` + `verify:offline` + `gitleaks` toàn history; suite mới nằm trong
  `verify:offline` nên CI phủ được

---

## Bài học quy trình

**`npm run verify:all | tail -25` che mất exit code** — exit trả về là của `tail`, luôn 0. Một lần
chạy ĐỎ suýt được báo là xanh (SQL test hardcode `scaled_reading = 15` theo công thức giả, trong
khi bảng thật cho raw 1 → 5). Dùng `set -o pipefail`, hoặc ghi ra file rồi đọc.

Phép thử đúng là **so với chính bảng quy đổi**, không với một con số cứng — thứ cần kiểm là "có tra
bảng không", không phải "bảng chứa số nào".

---

## Câu chưa giải quyết

1. Migration `20260805090000` đã sửa **tại chỗ** sau khi commit. An toàn vì nó chưa từng chạy trên
   remote (deploy còn đang chờ). Nếu remote đã áp trước khi bạn đọc dòng này thì cần một migration
   mới thay vì sửa file cũ.
2. Chưa deploy lên remote: 9 Edge Function + migration mới + `npm run verify:all:remote` (7 suite).
3. Đề fixture `af7c0109-…` còn trên local, kèm 1 lượt thi đã nộp — xoá được sau khi hạ `status`.
