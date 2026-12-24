# Phase 04 — Docs, QA tay, runbook deploy + chạy hàng loạt

## Context Links
- [plan.md](plan.md) · [phase-01](phase-01-rpc-ghi-noi-dung.md) · [phase-02](phase-02-server-khop-diff-chan-nham-de.md) ·
  [phase-03](phase-03-ui-trang-sua-de.md)
- `CLAUDE.md` §5 (đường nhập, "Cấu trúc đề khoá cứng"), §8 (cổng 2 `edit-exam`), §11
- `docs/deployment.md` mục "Sổ từ" (khuôn: điều kiện tiên quyết → thứ tự → lệnh → smoke → rollback), mục "Ghi chú"
  (`BOOT_ERROR` local khi function import `src/lib/**`)

## Overview
- Priority: P2. Status: in progress (docs + checklist 1–12 + verify:all xong; chờ PR/merge và việc user). Effort: 1.5h (chưa tính thời gian user chạy 30 đề). Phụ thuộc: 03.
- Cập nhật tài liệu. Chạy checklist tay trên local. Viết runbook remote (user chạy trên máy cá nhân, máy này chỉ có local).
  Hướng dẫn nạp giải thích mới cho 30 đề ETS 2022/2023/2026.

## Key Insights
- Không có function mới, không có bảng mới → danh sách 16 function trong `docs/deployment.md` giữ nguyên. Chỉ thêm 1
  migration và deploy lại 2 function.
- Thứ tự bắt buộc: `db push` → `edit-exam` + `import-exam` → `vercel`. Đẩy `edit-exam` trước `db push` thì preview vẫn chạy
  nhưng apply bị 500. Đẩy frontend trước function thì panel nhận 400 "action không hợp lệ".
- **Apply là ghi đè, không có undo trong app.** Đường lùi dữ liệu:
  - (a) nạp lại file trước đó (gói nhập gốc) bằng chính tính năng này
  - (b) trước lần chạy hàng loạt ĐẦU TIÊN, `pg_dump` riêng 2 bảng nội dung ra file NGOÀI repo (cùng tiền lệ "đã pg_dump
    phòng hờ" ở CLAUDE.md §10). File đó chứa nội dung đề → NEVER #4, không bao giờ vào repo.
- Smoke quan trọng nhất trên prod: nạp lại FILE GỐC đã dùng để nhập một đề → phải ra 0 thay đổi. Kết quả này chứng minh
  chuẩn hoá diff khớp với dữ liệu thật trên prod, trước khi ghi gì.

## Requirements
**CLAUDE.md** (giữ văn phong, sửa đúng chỗ):
- §5, sau danh sách "Hai đường nhập", thêm một đoạn:
  "**Cập nhật đề ĐÃ nhập từ Excel** (trang sửa đề → "Cập nhật từ Excel", `edit-exam?action=xlsx-preview|xlsx-apply`):
  cùng mẫu, parser, validator (bỏ qua cột media). Cấu trúc phải TRÙNG KHÍT đề trong DB (câu theo `question_no`, nhóm theo
  `(part, order)`), lệch là từ chối kèm số dòng. Server tự tính diff, cho xem trước, rồi ghi đè nội dung trong MỘT
  transaction (`apply_exam_content_update`, chỉ `service_role`). Chặn cứng khi > 10% ô tiếng Anh khác, vì đó là file của
  đề khác. KHÔNG ghi media hay `dictation_template`, KHÔNG chấm lại lượt cũ. Đây là đường nạp giải thích mới cho đề đã có
  học viên — ĐỪNG xoá đề rồi nhập lại."
- §5 "Cấu trúc đề khoá cứng": thêm "— kể cả khi cập nhật từ Excel".
- §8 mục 2 (`edit-exam?action=read`): thêm một câu "Cùng cổng cho `xlsx-preview`/`xlsx-apply` (§5). Preview chỉ trả đoạn
  trích ≤ 240 ký tự cho chủ đề."

**docs/deployment.md** — mục mới "Cập nhật đề từ Excel (migration `20261223090000_apply_exam_content_update.sql`)" đặt
sau "Sổ từ":
- Điều kiện tiên quyết, thứ tự deploy và lý do, lưu ý `BOOT_ERROR` local (edit-exam import `src/lib` + `scripts/lib`)
- Lệnh:
  ```bash
  git pull && npm ci                                   # main đã merge feat/xlsx-content-update, CI xanh
  supabase db push                                     # 20261223090000 — TRƯỚC edit-exam
  supabase functions deploy edit-exam import-exam      # import-exam: bước đọc xlsx chuyển sang _shared
  vercel --prod --token "$VERCEL_ACCESS_TOKEN"         # frontend sau function
  npm run verify:all:remote                            # gồm test:xlsx-update:remote
  ```
- Sao lưu trước lần chạy hàng loạt đầu tiên (ngoài repo):
  `pg_dump "$SUPABASE_DB_URL" --data-only --table=public.questions --table=public.question_groups -f
  ~/examinate-backups/exam-content-<yymmdd-hhmm>.sql`
- Smoke + rollback (dưới đây)

**Checklist tay — local** (`npm run dev` + `npx supabase functions serve`; đề nhập từ gói trong `~/Downloads`, có ≥ 1 lượt
luyện tập đã nộp và 1 lượt dictation do chính mình làm bằng tên học viên test):
1. Nạp lại đúng file gốc → "không có gì thay đổi", không có nút ghi.
2. File chỉ đổi giải thích, trên đề đã có lượt làm: preview chỉ có dòng Giải thích, 3 ví dụ, guard 0%, không bắt tick
   → ghi. Kiểm tra: tab Đáp án của học viên hiện giải thích mới (giữ xuống dòng); `/history/:id` của lượt cũ giữ nguyên
   điểm và Đúng/Sai; lịch sử dictation y nguyên; trang học viên của GV y nguyên.
3. File của đề khác (vd. Test 3 nạp vào Test 2) → bị từ chối ở bước cấu trúc (layout khác, kèm số dòng), không có nút ghi. Khung đỏ ~10% chỉ chặn file CÙNG layout nhưng nội dung khác (đã test tổng hợp ở 92,5%).
4. Lệch cấu trúc: đổi `group_key` của một câu Part 7 sang nhóm kề bên → lỗi `Questions` đúng dòng. Đánh lại `order` Part
   5 → lỗi `Groups`.
5. `answer` ≠ `answer_check` → lỗi validator, đúng dòng.
6. Đổi đáp án 1 câu (cả `answer` lẫn `answer_check`) → khung cảnh báo đáp án có số lượt đã nộp, bắt tick → ghi. Lượt cũ
   giữ Đúng/Sai cũ; màn xem lại hiện đáp án mới.
7. Đổi transcript: nhóm không có mẫu → "đục tự động đổi"; nhóm có mẫu GV đánh dấu → "mẫu … KHÔNG đổi theo" nếu transcript mới làm lệch mẫu (`template-drift`), "mẫu đục vẫn
   khớp" nếu mẫu còn khớp (`template-kept`). Sau khi ghi,
   thẻ nhóm hiện cảnh báo lệch (amber) quen thuộc, và mẫu vẫn nguyên.
8. Một ô giải thích để trống → dòng "Xoá trắng" + cảnh báo.
9. Có nhóm đang sửa chưa lưu → thẻ khoá. Lưu nhóm đó → mở khoá. Ghi xong → không nhóm nào "chưa lưu", nội dung mới hiện
   ngay.
10. Sửa typo trong một passage dài → danh sách thay đổi hiện đoạn trích quanh đúng chỗ sửa.
11. Đề đang ẩn (`is_disabled = true`) → vẫn cập nhật được (§8: sửa được mọi lúc).
12. File > 5 MB / file không phải xlsx → message rõ ràng.

**Smoke prod** (sau deploy, trước chạy hàng loạt):
- Mở trang sửa đề → thời gian tải trang không chậm rõ rệt so với trước (cold start có `exceljs`).
- Một đề ETS 2026 đã nhập: nạp FILE GỐC → 0 thay đổi. Nếu ra khác 0 → DỪNG, báo lại (chuẩn hoá lệch dữ liệu prod).
- Cùng đề: nạp file đã làm giàu → chỉ đổi giải thích (~200 câu), guard ~0% → ghi → xem tab Đáp án bằng một tên học viên
  test. Payload ~1 MB chạy được trên hosted.

**Chạy hàng loạt 30 đề** (user tự làm qua web): với mỗi đề → chọn file đã làm giàu → kiểm preview: chỉ có Giải thích,
không có thay đổi nội dung tiếng Anh, không cảnh báo đáp án/transcript → ghi. Có gì lạ (đổi đáp án, đổi transcript, guard
> 0%) → KHÔNG ghi, xem lại file. Ghi vào mục Kết quả: số đề, số câu mỗi đề (không ghi tên học viên).

## Architecture
```
máy dev (local)  : checklist 1–12 ──▶ merge PR (CI: verify:offline)
máy cá nhân      : db push → deploy edit-exam, import-exam → vercel → verify:all:remote
                   → pg_dump 2 bảng (ngoài repo) → smoke 1 đề (file gốc = 0, file làm giàu = chỉ giải thích)
                   → 30 đề qua web, từng đề một
```

## Related Code Files
**Sửa**
- `CLAUDE.md` — §5 (đoạn mới + "kể cả khi cập nhật từ Excel"), §8 mục 2
- `docs/deployment.md` — mục "Cập nhật đề từ Excel"
- `plans/261223-2059-cap-nhat-de-tu-excel/*.md` — status, mục Kết quả

## Implementation Steps
1. Sửa CLAUDE.md và docs/deployment.md theo Requirements. KHÔNG ghi URL prod, project ref, email, tên học viên (repo PUBLIC).
2. Chạy checklist tay 1–12 trên local. Lỗi → sửa ở phase tương ứng, chạy lại verify liên quan.
3. `npm run verify:all` xanh (local stack + `functions serve`).
4. Commit `docs: cập nhật đề từ excel và runbook deploy`. Mở PR từ `feat/xlsx-content-update`. Merge local `--no-ff` theo
   quy ước repo (không bấm nút GitHub). KHÔNG trailer `Co-Authored-By`.
5. Đưa user runbook remote + smoke + quy trình 30 đề. Ghi kết quả user báo vào mục Kết quả. Đổi status plan.

## Todo List
- [x] CLAUDE.md §5 + §8
- [x] docs/deployment.md mục mới
- [x] Checklist tay local 1–12 (đạt đủ 12 mục sau fix review, gồm mục 2 trang học viên GV; API + Puppeteer)
- [x] `npm run verify:all` xanh (local full chain, 2037 PASS, sau fix review)
- [ ] PR + merge (`feat/xlsx-content-update` → main, `--no-ff` local)
- [ ] (user) runbook remote + `pg_dump` + smoke prod
- [ ] (user) 30 đề ETS 2022/2023/2026

## Success Criteria
- Checklist 1–12 đạt trên local. `verify:all` xanh. CI xanh.
- Sau deploy, `verify:all:remote` xanh. Smoke: file gốc = 0 thay đổi, file làm giàu = chỉ giải thích.
- 30 đề đã có giải thích mới. Không lượt luyện tập/dictation nào đổi điểm (user kiểm ngẫu nhiên vài `/history`).

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| Ghi nhầm hàng loạt mà không có đường lùi | Thấp / Cao | Chặn nhầm đề + preview từng đề; `pg_dump` 2 bảng trước lần đầu; hoàn tác = nạp lại file gốc |
| Dữ liệu prod khác local (đã sửa tay) → file làm giàu ghi đè ngược bản sửa | TB / TB | Preview liệt kê mọi thay đổi ngoài giải thích; quy trình: có thay đổi tiếng Anh thì KHÔNG ghi |
| Deploy sai thứ tự | Thấp / TB | Runbook ghi rõ thứ tự + lý do; preview vẫn chạy nên không chặn ai |
| Rò nội dung/backup vào repo | Thấp / Cao | Backup ở `~/examinate-backups/`; gitleaks + `.gitignore` sẵn có; repo PUBLIC → nhắc trong runbook |
| Guard 10% gần như không tới được với file thật: đề khác bị chặn ở bước cấu trúc trước. Comment calibration ở `xlsx-update-guard.ts:5` ("luôn ≥ 99%") cần xem lại | TB / Thấp | Ghi ở Kết quả; sửa comment khi chạm file đó; checklist 3 đã đổi wording |
| `bad_file` lộ lỗi thư viện tiếng Anh ra UI tiếng Việt | Cao / Thấp | Nợ có sẵn, ghi ở phase 02; sửa nhỏ trước smoke prod nếu kịp |
| Tay test chưa đủ (mục 3, 6, 7, 9) → lỗi hiển thị sau ghi chỉ lộ khi chạy thật | TB / TB | Chạy tay trên đề local dùng thử trước khi làm 30 đề |

## Security Considerations
- Runbook không chứa giá trị thật (URL, ref, email). Biến môi trường lấy từ `.env.db-remote` trên máy cá nhân.
- File `pg_dump` chứa nội dung đề có bản quyền → để ngoài repo, xoá khi không cần (§12).
- Không đổi cấu hình bucket hay RLS.

## Rollback
- Code: `vercel rollback`; redeploy `edit-exam` + `import-exam` bản trước; migration MỚI `drop function
  apply_exam_content_update(jsonb)` nếu muốn bỏ hẳn (vô hại nếu để lại).
- Dữ liệu một đề: nạp lại file trước đó qua chính tính năng này. Toàn bộ: khôi phục 2 bảng từ `pg_dump` — việc này đè lên
  mọi sửa tay sau lúc dump, nên phải hỏi user trước.

## Next Steps
- Sinh file làm giàu cho ETS 2022/2023/2026 (việc nội dung riêng, ngoài plan).
- Sau 2–4 tuần: xem có cần "xuất đề ra Excel" không (sửa trên bản đang có thay vì gói gốc) — chỉ làm khi có nhu cầu thật.

## Kết quả
- Xong: CLAUDE.md §5 + §8 (kiểm: đoạn "Cập nhật đề ĐÃ nhập từ Excel", "kể cả khi cập nhật từ Excel", cổng `xlsx-preview|xlsx-apply`); `docs/deployment.md` mục "Cập nhật đề từ Excel".
- Tester (local, 2140): verify:all 1977 PASS (trước fix review); API QA 2a–2f đạt; Puppeteer UI 17/17 (trước fix review). Sau đó bổ sung đủ checklist 1–12 (xem Todo).
- Còn lại để đóng plan: (1) commit tách + PR + merge `--no-ff` local (chờ user duyệt); (2) user chạy runbook remote, smoke prod, 30 đề.
- Owner: (1)–(3) main agent; (4) user, trên máy cá nhân. Done khi: `verify:all` xanh, PR merged, smoke prod file gốc = 0 thay đổi, 30 đề có kết quả ghi ở mục này.

Unresolved questions:
- Guard có nên tới được với file thật, hay cấu trúc là lớp chính? Quyết định cách hiệu chỉnh ngưỡng 10%.
- Payload học viên ~800 KB (`practice-exam?action=answers`) có chấp nhận được với mọi đề trên hosted? Mới đo trên một đề 200 câu.
- Xoá đề QA local và học viên test trước khi chạy remote? Chưa được yêu cầu.
