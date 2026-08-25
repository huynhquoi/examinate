# Phase 05 — Kiểm chứng + gắn vào verify:all

## Context Links

- [plan.md](./plan.md) · [phase-01](./phase-01-rpc-thong-ke-luyen-tap.md) · [phase-02](./phase-02-edge-function-lich-su-hoc-sinh.md) · [phase-03](./phase-03-ui-gv-dashboard-luyen-tap.md) · [phase-04](./phase-04-ui-hoc-sinh-lich-su.md)
- Chuỗi suite: `/Users/huynh.van.quoi/Documents/examinate/package.json` (`verify:all`, `verify:all:remote`)
- Runner SQL: `/Users/huynh.van.quoi/Documents/examinate/scripts/run-sql-tests.sh`
- Quy trình deploy hiện có (KHÔNG có CI/CD, mọi bước thủ công):
  `/Users/huynh.van.quoi/Documents/examinate/docs/deployment.md`
- Tiền lệ lỗi từng xảy ra vì thiếu bước deploy remote:
  `plans/260817-2202-shell-goc-va-luyen-nghe-duc-lo/phase-02-*.md` (`dictation-start` quên deploy
  remote → 404/500 thật cho học sinh)
- CLAUDE.md §10 (kiểu bước verify)

## Overview

- **Priority:** P2
- **Status:** Pending
- **Effort:** 2.5h
- **Mô tả:** Đăng ký 2 suite mới vào `package.json` (phase này **sở hữu duy nhất** file đó), chạy
  toàn bộ `verify:all`, đi hết ma trận kiểm thủ công, rồi **deploy lên remote đúng thứ tự** (migration
  → Edge Function → verify remote → frontend). Không viết tính năng mới.

## Key Insights

- **`package.json` là điểm hợp lưu của 3 phase** (P1 thêm suite SQL, P2 thêm script verify, P5 nối
  vào `verify:all`). Ba phase cùng sửa một file là xung đột nếu chạy song song → **P5 giữ toàn bộ
  quyền sửa `package.json`**. P1/P2 chỉ viết file test và chạy nó bằng đường trực tiếp
  (`bash scripts/run-sql-tests.sh …` / `npx tsx scripts/…`).
- **Suite đã có là lưới an toàn thật, không phải thủ tục.** Ba suite phải xanh để chứng minh phase
  này không làm hỏng gì: `verify:practice-fn` + `verify:practice-scope` (bước trích xuất ở P2 không
  làm lệch `practice-submit`), `verify:student-bundle` (TanStack Query không lọt vào bundle HS),
  `test:schema` (allow-list RPC đã cập nhật).
- **Điều đáng kiểm nhất KHÔNG phải "số có hiện ra không" mà là "em A có xem được bài em B không".**
  Ma trận dưới đây đặt các ca cách ly định danh lên đầu.
- Không có test framework JS trong repo (không jest/vitest) — mọi kiểm tự động đi qua
  `scripts/verify-*.ts` (chạy trên đường dây thật) và `supabase/tests/*.sql`. Đừng thêm framework.
- **Repo KHÔNG có CI/CD** (`docs/deployment.md`): không GitHub Actions, deploy hoàn toàn thủ công
  qua `supabase db push` / `supabase functions deploy` / `vercel --prod`. `verify:all` chỉ chạy khi
  có người tự gõ — không có gate nào chặn merge nếu quên. Xây CI cho cả repo KHÔNG thuộc phạm vi
  plan này (YAGNI) — nhưng phase này PHẢI tự deploy đúng thứ tự (xem Implementation Steps), vì
  KHÔNG có bước nào khác trong 4 phase trước làm việc đó.
- **Chưa deploy = tính năng 404/500 thật cho người dùng cuối**, không phải rủi ro lý thuyết — đúng
  bug đã xảy ra ở plan `dictation-start` (quên `supabase functions deploy` trước khi học sinh bấm
  link mới). Phase này lặp lại đúng bài học đó.

## Requirements

**Functional**
- `package.json` có 3 script mới: `test:practice-dashboard`, `test:practice-dashboard:remote`,
  `verify:practice-history`.
- `verify:all` gọi cả 3 vế local; `verify:all:remote` gọi vế remote của suite SQL.
- Ma trận kiểm thủ công dưới đây chạy hết, mọi ca ĐẠT.
- **Deploy remote theo đúng thứ tự** trước khi coi phase xong: migration (`supabase db push`) →
  Edge Function (`supabase functions deploy practice-history`) → `npm run
  test:practice-dashboard:remote` → frontend (`vercel --prod`). Sai thứ tự (frontend trước backend)
  → HS/GV thấy route/nút mới nhưng gọi vào API/RPC chưa tồn tại → 404/500 thật.

**Non-functional**
- Thứ tự trong `verify:all`: `test:practice-dashboard` đặt cạnh `test:question-stats` (cùng loại
  SQL test); `verify:practice-history` đặt cạnh `verify:practice-fn`.
- Không sửa hành vi bất kỳ suite cũ nào. Suite cũ đổi trạng thái = đã đi chệch ở phase trước.

## Architecture

```
npm run verify:all
   ├─ … (suite hiện có, KHÔNG đổi)
   ├─ test:schema                  ← P1 đã thêm 4 hàm vào allow-list
   ├─ test:question-stats
   ├─ test:practice-dashboard      ← MỚI (P1 viết file, P5 đăng ký)
   ├─ test:practice
   ├─ verify:practice-fn           ← chứng minh P2 không làm lệch practice-submit
   ├─ verify:practice-history      ← MỚI (P2 viết file, P5 đăng ký)
   ├─ verify:practice-scope
   └─ verify:student-bundle        ← chứng minh P3/P4 không kéo TanStack Query vào bundle HS

Sau khi verify:all + ma trận thủ công ĐẠT — deploy remote (thủ công, KHÔNG có CI):
   1. supabase db push                                  (migration P1 lên remote)
   2. supabase functions deploy practice-history         (Edge Function P2 lên remote)
   3. npm run test:practice-dashboard:remote              (xác nhận RPC sống trên remote)
   4. vercel --prod                                       (frontend P3+P4 lên remote — SAU CÙNG)
```

## Related Code Files

**Modify**
- `/Users/huynh.van.quoi/Documents/examinate/package.json` — 3 script mới + nối vào 2 chuỗi.

**Read-only (không sửa)**
- `/Users/huynh.van.quoi/Documents/examinate/supabase/tests/practice-dashboard-stats.sql` (P1)
- `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-practice-history-fn.ts` (P2)

**Có thể phải sửa nếu phát hiện lỗi**
- Bất kỳ file nào của P1–P4. Sửa xong chạy lại từ đầu ma trận, không chạy lại một ca lẻ.

## Implementation Steps

1. Thêm 3 script vào `package.json` (giữ thứ tự alphabet của khối `verify:*` và `test:*` như file
   đang có):
   - `"test:practice-dashboard": "bash scripts/run-sql-tests.sh local supabase/tests/practice-dashboard-stats.sql"`
   - `"test:practice-dashboard:remote": "bash scripts/run-sql-tests.sh remote supabase/tests/practice-dashboard-stats.sql"`
   - `"verify:practice-history": "tsx scripts/verify-practice-history-fn.ts"`
2. Nối vào `verify:all` và `verify:all:remote` đúng vị trí ở sơ đồ trên.
3. `npm run db:reset` → dựng dữ liệu kiểm: 1 GV, 1 đề `practice_enabled = true` đã import đủ 200
   câu, 2 HS trong roster (gọi là **A** và **B**).
4. `npm run typecheck && npm run lint`.
5. `npm run verify:all`. Đỏ ở đâu → sửa ở phase sở hữu file đó, rồi chạy lại từ bước 4.
6. Đi hết ma trận thủ công (bảng dưới). Ghi kết quả từng ca.
7. Soát nội dung CLAUDE.md (không chỉ đếm route): (a) `grep -n "route không auth\|năm route\|sáu
   route" CLAUDE.md` — §2 NEVER #8 phải đã kể `/history`; (b) **đọc lại nguyên văn** đoạn §9 P4
   thêm — phải có đúng câu "tắt `practice_enabled` không ảnh hưởng các lượt đã nộp, chỉ chặn luyện
   mới" (quyết định đã chốt ở P2), không phải một câu diễn giải khác nghĩa; (c) đọc đoạn §8 P4 thêm
   — phải mô tả đúng gate 2 điều kiện của `detail-action` (chủ sở hữu + `submitted_at`, KHÔNG có
   `practice_enabled`), khớp với những gì P2 thực sự cài. Đây là bước SOÁT, không phải bước VIẾT —
   sai ở đây thì sửa lại CLAUDE.md tại chỗ, không đẩy ngược về P4.
8. `npm run build` (bảo đảm bundle production dựng được) rồi `npm run verify:student-bundle` lần
   nữa — lớp kiểm BUNDLE của suite đó cần `dist/`.
9. **Deploy remote, đúng thứ tự backend → verify → frontend** (xem Architecture):
   `supabase db push` → `supabase functions deploy practice-history` →
   `npm run test:practice-dashboard:remote` (phải XANH trước khi qua bước kế) → `vercel --prod`.
   Sau khi deploy xong, mở bản production thật: `/teacher/practice` và `/history` phải chạy được,
   không 404/500.

## Ma trận kiểm thủ công

**Nhóm 1 — cách ly định danh (quan trọng nhất)**

| # | Ca | Kỳ vọng |
|---|---|---|
| 1.1 | A luyện Part 5 (nộp), B luyện Part 7 (nộp). Mở `/history` bằng token A | Chỉ thấy lượt của A. Không có dòng nào của B |
| 1.2 | Lấy `attemptId` của B, mở `/history/<attemptId-của-B>` bằng token A | 403 → thông báo từ chối tại chỗ. **KHÔNG** bị đá về form nhập tên |
| 1.3 | Gọi `practice-history` bằng `curl` với `action:'list'` + thêm field `studentId` của B | Field bị bỏ qua; vẫn chỉ trả lượt của A |
| 1.4 | Token rác (`00000000-0000-0000-0000-000000000000`) | 403 `invalid_identity`, cùng thông điệp ca 1.2 |
| 1.5 | A bắt đầu một lượt rồi KHÔNG nộp; mở `/history/<attemptId-đó>` | 403 (chưa có gì để xem lại). Dòng đó ở `/history` mờ + không bấm được |

**Nhóm 2 — phạm vi đáp án (§8, điều kiện thứ ba)**

| # | Ca | Kỳ vọng |
|---|---|---|
| 2.1 | A luyện **Part 5** rồi mở chi tiết lượt đó | Payload có **đúng 30 câu**, không phải 200. Có `correct_answer` + `explanation` |
| 2.2 | A luyện **Part 3 + Part 6** rồi mở chi tiết | Chỉ câu của Part 3 và Part 6. Không câu nào part khác |
| 2.3 | A luyện **full test** rồi mở chi tiết | 200 câu + điểm quy đổi Nghe/Đọc/tổng |
| 2.4 | `grep -c correct_answer` trên payload của `action:'list'` | **0** — danh sách không bao giờ chứa nội dung câu hỏi |

**Nhóm 3 — số của GV**

| # | Ca | Kỳ vọng |
|---|---|---|
| 3.1 | A luyện đề X **3 lần** (nộp cả 3), B luyện đề X **1 lần**. Mở tab "Luyện tập" của đề X | 4 lượt, 2 học sinh |
| 3.2 | Bảng câu hay sai của đề X | Gộp cả A và B; một câu cả hai cùng sai → `times_wrong = 2` |
| 3.3 | `/teacher/practice` | Đề X có 4 lượt / 2 HS; đề chưa ai luyện hiện 0, không mất khỏi bảng |
| 3.4 | Top câu sai toàn hệ thống với 2 đề khác nhau, cùng `question_no` 101 | **Hai dòng riêng**, mỗi dòng ghi tên đề — không gộp thành một |
| 3.5 | Đối chiếu từng số ở 3.1–3.4 bằng `psql` đếm tay | Khớp tuyệt đối |
| 3.6 | **Bắt buộc** (không phải "nếu dựng được" — seed thẳng bằng SQL fixture: 1 hàng `auth.users` +1 GV thứ hai qua `supabase/tests` là đủ, không cần UI đăng ký). Đăng nhập GV thứ hai, mở `/teacher/practice` | 0 hàng, không lỗi. Gọi RPC theo-đề của đề GV kia → thông báo "không phải của bạn". Đây là bằng chứng UI DUY NHẤT cho việc cách ly GV — suite SQL ở P1 chỉ kiểm ở lớp RPC, không kiểm hook/component thật |

**Nhóm 4 — không hồi quy (đường thi thật + trang cũ)**

| # | Ca | Kỳ vọng |
|---|---|---|
| 4.1 | Mở `/t/:token` một attempt thi thật đang `in_progress` | **KHÔNG** bị hỏi tên. Làm bài, đổi đáp án, F5 → đáp án còn |
| 4.2 | Nộp một lượt luyện tập bằng `/practice` (đường cũ) | Màn xem lại hiện y như trước bước trích xuất ở P2 |
| 4.3 | Tab "Điểm thi thật" ở `results.tsx` | Mở review / đóng review / tải CSV / bảng điểm / thống kê đều như trước |
| 4.4 | `/teacher/students/:id/practice` | Hai bảng và hai bộ lọc đề vẫn đúng (bảng lịch sử đã bị di chuyển file ở P3) |
| 4.5 | Sidebar HS ở trạng thái thu gọn + ở màn 375px | 3 mục đọc được, không tràn |
| 4.6 | GV tắt `practice_enabled` của đề X, HS đang xem `/history` | Danh sách vẫn xem được. Mở chi tiết một lượt ĐÃ NỘP trước đó của đề X → **vẫn trả 200 kèm đáp án** (quyết định đã chốt ở P2: tắt cờ chỉ ẩn đề khỏi `practice-hub`, không ẩn lịch sử/chi tiết đã nộp) |
| 4.7 | GV sửa `correct_answer` của 1 câu trong đề X (đang `is_published=false`), HS mở lại `/history/:id` của lượt ĐÃ luyện câu đó TRƯỚC khi sửa | Payload hiện đáp án MỚI kề `isCorrect` CŨ (đông cứng lúc nộp) — biết trước đây là rủi ro ĐÃ CHẤP NHẬN (P2 Security Considerations), không phải bug cần chặn. Ghi nhận, không fail ca này |

## Todo List

- [x] 3 script mới trong `package.json`
- [x] Nối `verify:all` + `verify:all:remote`
- [x] `db:reset` + dựng dữ liệu (1 GV, 1 đề, 2 HS) — **và 1 GV thứ hai + 1 đề thứ hai** (bắt buộc
      cho ca 3.4 và 3.6, không phải tuỳ chọn)
- [x] `typecheck` + `lint`
- [x] `verify:all` XANH toàn bộ
- [x] Nhóm 1 (5 ca cách ly định danh)
- [x] Nhóm 2 (4 ca phạm vi đáp án)
- [x] Nhóm 3 (6 ca số của GV, có đối chiếu `psql`)
- [x] Nhóm 4 (7 ca không hồi quy, gồm 4.7 mới)
- [x] Soát CLAUDE.md: `grep` §2 đã kể `/history` **+ đọc nội dung** §8/§9 khớp đúng những gì P2/P4
      thực sự cài (không chỉ đếm route)
- [x] `npm run build` + `verify:student-bundle` lần cuối (lớp kiểm bundle cần `dist/`)
- [x] Deploy remote đúng thứ tự: `db push` → `functions deploy practice-history` →
      `test:practice-dashboard:remote` XANH → `vercel --prod`
- [x] Mở bản production thật, xác nhận `/teacher/practice` và `/history` chạy được, không 404/500

## Success Criteria

- `npm run verify:all` XANH — **không** suite cũ nào đổi trạng thái.
- 23 ca trong ma trận ĐẠT hết (thêm 3.6 bắt buộc + 4.7 mới). Ca 1.1–1.5 và 2.1–2.4 là **chặn
  cứng**: một ca đỏ ở hai nhóm này là lỗi bảo mật, không phải lỗi hiển thị — dừng, sửa, chạy lại
  toàn bộ.
- Mọi số trên UI GV khớp đếm tay bằng `psql`.
- `npm run build` thành công; `verify:student-bundle` xanh ở cả hai lớp (nguồn + bundle).
- CLAUDE.md §2/§8/§9/§10 đã phản ánh route và gate mới, **nội dung đã đọc lại** (không chỉ grep
  đếm route).
- Migration + Edge Function + frontend đã deploy lên remote đúng thứ tự; `/teacher/practice` và
  `/history` chạy được trên production thật, không 404/500.

## Risk Assessment

| Rủi ro | Khả năng | Ảnh hưởng | Đối phó |
|---|---|---|---|
| Sửa suite cũ cho "xanh" thay vì sửa code | Trung bình | **Nghiêm trọng** — mất lưới an toàn | Suite cũ là read-only trong phase này; đỏ = sửa code ở phase sở hữu |
| Chỉ chạy `verify:all` mà bỏ ma trận thủ công | Cao | Lỗi cách ly định danh lọt qua (không suite nào phủ UI) | Nhóm 1+2 là mục Todo riêng, có ID từng ca |
| Dữ liệu kiểm chỉ có 1 HS | Trung bình | Ca 1.1–1.3 và 3.1–3.2 vô nghĩa | Bước 3 bắt buộc 2 HS |
| Ca 3.4 bỏ qua vì chỉ có 1 đề | Trung bình | Không bắt được lỗi gộp thiếu `exam_id` | Cần 2 đề `practice_enabled`; nếu chỉ có 1, import thêm hoặc bật cờ cho đề cũ |
| `verify:student-bundle` chạy trước `build` | Trung bình | Lớp kiểm BUNDLE lặng lẽ bỏ qua | Bước 8 chạy sau `npm run build` |
| Deploy frontend TRƯỚC backend (thứ tự ngược) | Trung bình | **Cao** — HS/GV thấy route/nút mới, gọi API/RPC chưa tồn tại → 404/500 thật (đúng lỗi đã xảy ra ở `dictation-start`) | Bước 9 ghi rõ thứ tự: db push → functions deploy → verify remote XANH → mới `vercel --prod` |
| Chỉ soát CLAUDE.md bằng `grep` đếm route, không đọc nội dung | Trung bình | Tài liệu nguồn-sự-thật ghi sai gate thật (vd. quên câu "practice_enabled không ảnh hưởng lượt đã nộp") | Bước 7 tách rõ (a) grep đếm + (b)(c) đọc nội dung đối chiếu với P2 |

**Rollback:** phase này chỉ sửa `package.json`. Hoàn tác = revert 3 script + 2 chuỗi. Nếu ma trận
phát hiện lỗi chặn cứng ở Nhóm 1/2 → revert phase sở hữu (P2 hoặc P4), **không** vá tại đây.

## Security Considerations

- Nhóm 1 là bài kiểm bảo mật chính: `student_id` phải luôn suy ra từ `identityToken`, không bao giờ
  từ body (ca 1.3 chứng minh trực tiếp).
- Nhóm 2 kiểm điều kiện thứ ba của §8 (lọc theo scope) — điều kiện dễ quên nhất và hỏng nặng nhất.
- Ca 2.4 chứng minh `action:'list'` không phải một lối ra của nội dung câu hỏi.
- Ca 3.6 kiểm gate `auth.uid()` của 4 RPC: hàm theo-đề raise `42501`, hàm toàn-hệ-thống trả 0 hàng.
- Ca 4.1 kiểm bất biến quan trọng nhất của khu học sinh: gate định danh **không** được chạm
  `/t/:token`.
- **Không** commit dữ liệu kiểm (đề, media, `.xlsx`) — NEVER #6, `.gitignore` đã chặn.

## Next Steps

- Sau khi ma trận ĐẠT và deploy remote xong: hand off cho `reviewer` agent theo
  `primary-workflow.md` §3.
- Quyết định `practice_enabled` không gác `detail` đã CHỐT (P2, không còn mở) — ca 4.6/4.7 đã viết
  đúng hướng đó, không cần sửa lại trừ khi user đổi ý ở phiên sau.
- Cân nhắc (KHÔNG thuộc plan này): xuất CSV cho bảng dashboard luyện tập — chỉ làm khi GV thật sự
  hỏi (YAGNI). Rate-limit/token-rotation cho `identityToken` cũng KHÔNG thuộc phạm vi plan này —
  user đã xác nhận chấp nhận rủi ro tồn dư (token vĩnh viễn) vì luyện tập giờ mở liên tục, không
  còn là chế độ hiếm khi bật.
</content>
