# Phase 05 — Verify, docs, runbook deploy

**Status: Done 2026-12-24 (đợt 1)** · còn: checklist tay mục 2 (Telex/Alt) + PR, cho user

## Context Links
- [plan.md](plan.md) · phase 01–04 (mục "Next Steps") · `package.json` (`verify:offline`, `verify:all`, `verify:all:remote`)
- `docs/deployment.md` (dòng danh sách 16 function ở mục Backend; mục mới nhất "Cập nhật đề từ Excel" làm khuôn)
- `CLAUDE.md` §2 #8, §4, §6, §8 · `.github/workflows/ci.yml` (CI chạy `verify:offline`)

## Overview
- Priority P2 · Done (đợt 1) · 3h · phụ thuộc 01–04 merge vào nhánh.
- Chủ DUY NHẤT của `package.json`, `docs/deployment.md`, `CLAUDE.md` trong plan này: wire script test mới, viết runbook,
  sửa tài liệu chỗ hành vi đổi, chạy toàn bộ kiểm + checklist tay.

## Key Insights
- Phase 01–04 đã tạo file test và chạy bằng `npx tsx …` / `bash scripts/run-sql-tests.sh …`; ở đây chỉ thêm entry.
  Khuôn hiện tại: check thuần mới gần đây chỉ thêm vào `verify:offline` (vd `verify:practice-step-params`); check cần DB/
  function thêm vào `verify:all`; test SQL thêm vào `verify:all` + bản `:remote` vào `verify:all:remote`.
- Thứ tự deploy: `db push` TRƯỚC function (`practice-hub` mới gọi `practice_hub_tags` → 500 nếu thiếu RPC; part-stats/
  segments cũng vậy) → function → frontend (frontend mới gọi `dictation-segments`/`part-stats`; function cũ → 404/400).
  Ngược lại an toàn: frontend cũ bỏ qua field mới (`examCount`, `neighbors`).
- Thao tác remote (db push, functions deploy, vercel) là LỆNH CHO USER chạy trên máy cá nhân — không phải bước implementer.
- Danh sách function: 16 → 17 (`dictation-segments`).

## Requirements
**`package.json`** (thêm entry, giữ nguyên thứ tự cũ)
| Script | Lệnh | Gắn vào |
|---|---|---|
| `verify:listening-player` | `tsx scripts/verify-listening-player-logic.ts` | `verify:offline` |
| `verify:part-accuracy` | `tsx scripts/verify-part-accuracy.ts` | `verify:offline` |
| `test:exam-detail-stats` (+`:remote`) | `bash scripts/run-sql-tests.sh local|remote supabase/tests/exam-detail-stats.sql` | `verify:all` (+`verify:all:remote`) |
| `test:dictation-segments` (+`:remote`) | `… supabase/tests/dictation-segments-page.sql` | `verify:all` (+`verify:all:remote`) |
| `verify:exam-detail-stats` | `tsx scripts/verify-exam-detail-stats-fn.ts` | `verify:all` |
| `verify:dictation-segments` | `tsx scripts/verify-dictation-segments-fn.ts` | `verify:all` |
`test:hub-page`, `verify:practice-flow`, `verify:breadcrumbs` đã có sẵn trong chuỗi (phase 02/04 chỉ mở rộng nội dung).

**`docs/deployment.md`**: mục mới "Mượn UI byetoeic (migration `20261224090000` → `20261224110000`)" theo khuôn mục
"Cập nhật đề từ Excel": tóm tắt (3 RPC chỉ `service_role`, 1 function mới, 3 function sửa), điều kiện tiên quyết (main
đã merge nhánh, CI xanh), thứ tự + lý do, khối lệnh, smoke prod, rollback. Sửa dòng "16 functions" → 17, thêm
`dictation-segments`.
```bash
git pull && npm ci
supabase db push                                                    # 3 migration — TRƯỚC function
supabase functions deploy practice-hub practice-exam practice-history dictation-segments
vercel --prod --token "$VERCEL_ACCESS_TOKEN"                        # frontend SAU function
npm run verify:all:remote                                           # gồm test:exam-detail-stats:remote, test:dictation-segments:remote
```
Smoke prod (một tên học viên test): hub card + chip số đề + panel; Full test → Huỷ (không lượt dở mới) → Bắt đầu; trang
đề: 3 ô, % theo Part khớp trang kết quả, đề trước/sau; `/dictation/parts` lọc + vào một đoạn; player ở tab Đáp án +
dictation (tốc độ giữ qua F5). Rollback: `vercel rollback`; deploy lại 3 function bản trước; `supabase functions delete
dictation-segments`; RPC để lại vô hại (bỏ hẳn = migration drop riêng).

**`CLAUDE.md`** (chỉ chỗ hành vi đổi, giữ giọng văn hiện có)
- §2 #8: thêm `dictation-segments` vào danh sách function gate `is_disabled`.
- §6 "Trang xem lại … bật `controls`": đổi thành player chung (tốc độ 0.75/1/1.25 nhớ trên máy, lùi 3s, lặp A-B, phím
  Alt) — vẫn tua/nghe lại tự do; màn làm bài không đổi.
- §8: một câu — `dictation-segments` chỉ trả metadata đoạn (không transcript/template, không đọc `questions`).
- §4: `practice_attempts.part` → `parts integer[]` (đang sai; part-stats dựa vào cột này).

## Architecture
Không có code mới. Luồng kiểm: `typecheck` → `lint` → `verify:offline` (CI) → `verify:all` (local, cần
`npx supabase functions serve` từ repo này) → checklist tay → PR → user deploy theo runbook → `verify:all:remote`.

## Related Code Files (sở hữu của phase này)
**Sửa:** `package.json` · `docs/deployment.md` · `CLAUDE.md` · `plan.md` + các phase file (Status, Kết quả)
**Không tạo code.** Không đụng file của phase 01–04 (lỗi phát hiện ở đây → trả về phase sở hữu file đó sửa).

## Implementation Steps
1. Thêm entry `package.json` như bảng; `npm run verify:offline` xanh (đúng thứ CI chạy).
2. `npm run typecheck && npm run lint`; `npm run verify:all` local (stack đang chạy; KHÔNG `db:reset`; migration đã áp bằng
   `npx supabase migration up [--include-all]`). Đỏ → trả về phase chủ file.
3. Viết mục runbook + sửa dòng danh sách function trong `docs/deployment.md`.
4. Sửa 4 chỗ `CLAUDE.md`.
5. Checklist tay (máy thật, ghi kết quả vào "Kết quả", KHÔNG ghi tên học viên thật — repo PUBLIC):
   1. Player: Chrome + Safari macOS, mobile (iOS Safari/Android Chrome): phát/dừng, lùi 3s, 3 tốc độ, A-B, tua.
   2. Phím Alt khi đang gõ ô dictation với bộ gõ Telex: Alt+P/J/,/./A/B/X chạy, không chèn ký tự lạ, gõ dấu vẫn đúng.
      Có máy Windows thì thử Chrome + Firefox (Alt+B không mở menu Bookmarks).
   3. Tốc độ chọn 0.75 → sang đoạn khác + F5 vẫn 0.75. Tab Đáp án: Alt nhắm player vừa bấm; phát cái mới dừng cái cũ.
   4. `/practice/:id/do` phần Nghe: phát tuần tự như cũ, không nút điều khiển mới, phím Alt không làm gì.
   5. Hub 375/768/1024/1440: 1→2 cột, panel chỉ từ `lg`, sticky khi cuộn; Network: 1 request `practice-history` list.
   6. Full test ≤ 2 thao tác; Huỷ → không lượt dở mới (`/history`). Chip tag: số khớp số card khi bấm tag.
   7. Trang đề: % theo Part = cộng dồn trang kết quả từng lượt (2 lượt, có câu bỏ trống); empty state; đề trước/sau đúng
      thứ tự hub khi đang lọc tag; nút full test trang đề qua dialog.
   8. `/dictation`: card mới + "Nghe điền từ"; tab Theo Part: lọc, chưa làm, phân trang, Back giữ lọc; ẩn đề → biến mất.
6. Cập nhật Status trong `plan.md` (+ `status: completed` frontmatter khi xong hết); ghi `Docs impact: minor`.
7. Commit `docs: runbook và tài liệu mượn ui byetoeic` + `chore: thêm script kiểm vào package.json` (tách theo thay đổi thật).
   PR theo memory: merge local `--no-ff`, không bấm nút GitHub. Không trailer `Co-Authored-By`.

## Todo List
- [x] Entry `package.json` + `verify:offline` xanh
- [x] typecheck / lint / `verify:all` local xanh
- [x] Runbook `docs/deployment.md` + danh sách 17 function
- [x] 4 chỗ `CLAUDE.md`
- [x] Checklist 3, 4, 5 (375/1440), 6, 8 — tester Chromium headless pass
- [ ] Checklist tay còn lại (user): 1 Safari/mobile, 2 Telex/Windows Alt, 7 đối chiếu % với trang kết quả
- [ ] Status plan + PR

## Success Criteria (study-context)
- `npm run verify:offline` xanh (CI) và `verify:all` local xanh; `verify:student-bundle` xanh (không TanStack ở route HS).
- Runbook đủ thứ tự + lý do + smoke + rollback; CLAUDE.md khớp hành vi mới; mọi acceptance criterion có bằng chứng
  (test tự động hoặc mục checklist tay) ghi ở "Kết quả" của phase tương ứng.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| Deploy sai thứ tự → hub 500 | TB / Cao | runbook ghi rõ `db push` trước; smoke hub ngay sau deploy function |
| `verify:all:remote` để lại dữ liệu test trên prod | Thấp / TB | test SQL chạy trong transaction + rollback (khuôn sẵn có) |
| Checklist Alt không có máy Windows | Cao / Thấp | ghi "chưa thử" vào Kết quả, không chặn merge |

## Security Considerations
- Docs/runbook không chứa URL prod, project ref, email, tên học viên (repo PUBLIC, CLAUDE.md §9). Không commit ảnh chụp.

## Next Steps
- User chạy runbook trên máy cá nhân; sau đó `verify:all:remote` + smoke prod; cập nhật memory "deploy pending".

## Kết quả
- Đã làm (2026-12-24): 6 script + 2 cặp `:remote` vào `package.json` (offline: listening-player, part-accuracy; all: test/verify exam-detail-stats, dictation-segments; all:remote: 2 test SQL); runbook "Mượn UI byetoeic" + 17 function ở `docs/deployment.md`; `CLAUDE.md` §2 #8, §4 (`parts integer[]`), §6, §8.
- Exit code: `verify:offline` 0, `typecheck` 0, `lint` 0 (4 warning cũ, 0 error), `verify:all` 0, từng script mới 0.
- Sau fix biểu đồ (`practice-score-trend-chart.tsx`): chạy lại toàn bộ — `verify:all` 2114 PASS, mọi lệnh exit 0.
- Reviewer 8.5/10, 0 critical (`plans/reports/reviewer-261224-1150-byetoeic-wave-1.md`); 3 điểm nhỏ chuyển sang phase 06/07. Evidence gate SEALED.
- Checklist tay còn (user): 1, 2, 7. PR: chưa (một PR chung sau đợt 2).
- Docs impact: minor
