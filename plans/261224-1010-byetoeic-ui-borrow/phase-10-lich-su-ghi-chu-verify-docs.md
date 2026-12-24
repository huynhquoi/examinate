# Phase 10 — Panel "Lịch sử luyện đề", `/history` có Luyện tập, Ghi chú theo đề, verify + docs + runbook (G3–G5)

## Context Links
- [plan.md](plan.md) · phase 06 (`exam-activity.ts`, `progress-ring.tsx`, card `links.noteCount`) · phase 07
  (`studySessions`, vocab `exam-counts`, `list examId`) · ảnh mẫu hub + panel (chỉ bố cục)
- Panel cũ: `src/features/practice/components/recent-history-panel.tsx`; hub `practice-hub-view.tsx`; `/history`
  `src/routes/history.tsx`; trang đề `exam-practice-history.tsx` (+ trend chart); bảng dùng chung
  `src/components/practice-history-table.tsx` (CÒN dùng ở trang GV `student-practice-tab.tsx` → KHÔNG đổi)
- Sổ từ: `src/routes/vocab.tsx` (`?deck=`), `src/features/vocab/{vocab-api,use-vocab-list,vocab-types}.ts`
- Mẫu store: `src/lib/theme/theme-preference-store.ts` (`safeLocalStorage` + `useSyncExternalStore`)
- Verify/docs: như phase 05 (`package.json` chuỗi `verify:offline`/`verify:all`/`:remote`, `docs/deployment.md`, `CLAUDE.md`)

## Overview
- Priority P2 · Done 2026-12-24 (còn tay: Telex + Alt, thiết bị thật) · 7h · code sau 06 + 07 (song song 08, 09) · bước verify/docs CHỜ 08 + 09 merge.
- Chủ DUY NHẤT của `package.json`, `docs/deployment.md`, `CLAUDE.md` cho đợt 06–10 (như phase 05 của đợt 01–05).

## Key Insights
- Mọi số của panel/card tính từ MỘT `practice-history` list (attempts + studySessions) → thêm đúng 1 request mới ở hub:
  vocab `exam-counts` (vocab là cổng đọc DUY NHẤT của `vocab_cards`) → `noteCount` cho card.
- "Đang dở" = phiên Luyện tập mở còn câu + lượt Thi thử chưa nộp; "Lượt thi thử" = lượt đã nộp; "Điểm cao nhất" =
  max `total_score` của lượt full đã nộp ("-" nếu không) — Luyện tập KHÔNG vào hai số sau (G5).
- Trang GV dùng `PracticeHistoryTable` → bảng đó GIỮ NGUYÊN; trang học viên dùng component mới gộp 2 nguồn + lọc.
- Hàng phiên Luyện tập: không có trang chi tiết phiên (YAGNI) → dở: "Tiếp tục" → `/practice/:id/study?parts=`; xong/đã
  đóng: → `/practice/:examId`. Đề đã ẩn: link study/trang đề báo "Đề không còn mở" (gate có sẵn), dòng lịch sử vẫn hiện.
- Planner chốt (c) "panel không thu gọn" bị G4 ĐẢO → nút thu gọn, nhớ `safeLocalStorage` key
  `examinate:history-panel-collapsed`; thu gọn = chỉ còn header (cột phải hẹp lại `lg:grid-cols-[1fr_auto]`).

## Requirements
**G4 panel** (`hidden lg:block`, sticky như cũ): header icon `History` + "Lịch sử luyện đề" + nút thu gọn (`aria-expanded`).
3 ô số (Đang dở · Lượt thi thử · Điểm cao nhất). Lọc phân đoạn Tất cả / Thi thử / Luyện tập. Mục nhóm theo ngày (Hôm nay /
Hôm qua / dd/MM), tối đa 8 mục: ring + tên đề + "{Thi thử|Luyện tập} · {Full test|Part …} · {785/990 | 24/30 câu đúng |
1/6 câu}" + giờ HH:mm; phiên dở nền success-soft + nút nhỏ "Tiếp tục". Lượt Thi thử → `/history/:attemptId`. Chân
"Xem tất cả lịch sử →" `/history`. Loading/lỗi/rỗng như cũ (không chặn hub).
**G5 `/history`**: cùng lọc 3 nút (URL `?mode=test|study`), danh sách gộp sắp theo thời điểm (nộp | hoạt động cuối),
nhóm theo ngày. Trang đề `#lich-su` (đích "Lịch sử (n)"): khối lịch sử có `id="lich-su"`, gộp 2 nguồn của đề (trend chart
giữ, chỉ Thi thử).
**G3 Ghi chú**: hub (+ trang đề nếu cần số) gọi `vocabExamCounts()` một lần → `noteCount` của card; lỗi → ẩn số.
`/vocab?exam=:id`: lọc thẻ theo đề (gửi `examId` cho `list`), chip "Từ đề: {tên}" + nút bỏ lọc; kết hợp được với `deck`
và tìm. Tên đề lấy `examTitle` của thẻ đầu trang (payload `list` đã có); 0 thẻ → nhãn chung "Từ đề này" (không thêm request).
**Verify + docs** (bảng script dưới), runbook, CLAUDE.md.

## Architecture
```
PracticeHubView ─ usePracticeHistoryList(null) ─┬─ exam-activity (card)       ─ HistoryPanel(state, collapsed)
                ├─ useVocabExamCounts() ─▶ vocab {action:'exam-counts'}       ├─ history-feed.ts (thuần: gộp, lọc,
                                                                               │   nhóm ngày, 3 số)
/history ─ StudentActivityList(mode) ◀── history-feed.ts ──▶ ExamPracticeHistory (#lich-su)
/vocab?exam= ─ useVocabList({deck,q,page,examId}) ─▶ vocab list {examId}
```

## Related Code Files (sở hữu)
**Tạo:** `src/features/practice/history-feed.ts` · `scripts/verify-history-feed.ts` · `src/features/practice/
history-panel-collapse-store.ts` · `src/features/practice/use-vocab-exam-counts.ts` · `src/features/practice/components/
{history-panel,history-feed-item,student-activity-list}.tsx`
**Sửa:** `practice-hub-view.tsx` · `routes/history.tsx` · `exam-practice-history.tsx` · `src/features/vocab/
{vocab-api,use-vocab-list,vocab-types}.ts` · `src/routes/vocab.tsx` · `package.json` · `docs/deployment.md` · `CLAUDE.md` ·
`plan.md` + phase 06–10 (Status, Kết quả)
**Xoá:** `recent-history-panel.tsx` · **Không đụng:** `practice-history-table.tsx`, trang GV, `supabase/**`, `app.tsx`.

## Implementation Steps
1. `history-feed.ts` + `verify-history-feed.ts` (`npx tsx`): gộp + sắp, lọc mode, nhóm ngày quanh nửa đêm, 3 số (Luyện
   tập không vào lượt/điểm cao), phiên đóng không "Tiếp tục".
2. Store thu gọn + panel mới + item; hub dùng panel + `useVocabExamCounts` (state thuần, cờ `cancelled`).
3. `StudentActivityList`; `/history` lọc URL; `exam-practice-history` gộp + `id="lich-su"` (cuộn tới khi URL có hash).
4. Vocab: API `examId` + `vocabExamCounts`; `use-vocab-list` thêm `examId`; `/vocab?exam=` chip lọc. `npx tsx
   scripts/verify-action-contract.ts` (vocab vẫn gửi action trong body).
5. `package.json` (giữ thứ tự cũ):
| Script | Lệnh | Gắn vào |
|---|---|---|
| `verify:exam-activity` · `verify:study-session-logic` · `verify:home-goals` · `verify:history-feed` | `tsx scripts/…` | `verify:offline` |
| `test:study-mode` (+`:remote`) · `test:student-home-progress` (+`:remote`) | `bash scripts/run-sql-tests.sh local|remote …` | `verify:all` (+`:remote`) |
| `verify:practice-study` · `verify:wrong-questions` | `tsx scripts/verify-…-fn.ts` | `verify:all` |
6. `npm run typecheck && npm run lint && npm run verify:offline && npm run verify:all` (local, `functions serve`, KHÔNG
   `db:reset`). Đỏ → trả phase chủ file.
7. `docs/deployment.md` mục "Chế độ Luyện tập + trang chủ mới" (khuôn mục byetoeic): 2 migration (`20261224120000`,
   `…130000`) → function (`practice-study` MỚI, `practice-history`, `practice-exam`, `vocab`, `student-home`,
   `delete-exam`) → frontend; 17 → 18 function; smoke prod; rollback. Lệnh remote = việc của USER trên máy cá nhân.
8. `CLAUDE.md`: §2 #8 thêm `practice-study` + `practice-exam?action=wrong`; §4 `study_sessions`/`study_answers`/
   `study_checks`/`vocab_review_events` + lý do bảng riêng (Luyện tập không phải scope của `practice_attempts`); §7 route
   `/study` không chặn rời trang (đáp án lưu mỗi nhóm); §8 cổng đáp án thứ 4 (`check` theo nhóm) + `wrong` (gate
   `is_disabled`); dòng "Luyện tập không vào điểm/H3/trang GV".
9. Checklist tay (ghi Kết quả, không tên thật): hub panel 1024/1440 + thu gọn giữ qua F5; lọc; Tiếp tục từ panel/card;
   `/history` 3 lọc; Ghi chú (n) → `/vocab?exam=` đúng số thẻ; Câu sai; trang chủ; dark mode; Telex + Alt ở màn study.
10. Commit tách: `feat: panel lịch sử luyện đề và lịch sử có luyện tập` · `feat: lọc sổ từ theo đề` · `chore: thêm script
    kiểm` · `docs: runbook chế độ luyện tập và trang chủ`. PR merge local `--no-ff`; không trailer `Co-Authored-By`.

## Todo List
- [x] `history-feed.ts` + verify offline
- [x] Panel mới + thu gọn + số Ghi chú trên card
- [x] `/history` + trang đề gộp Luyện tập
- [x] `/vocab?exam=`
- [x] `package.json`, `verify:offline` + `verify:all` xanh
- [x] Runbook + CLAUDE.md; checklist tay; Status plan

## Success Criteria (study-context)
- Panel: thu gọn nhớ qua F5, 3 ô số đúng luật G5, lọc 3 nút, nhóm ngày, phiên dở có Tiếp tục; ẩn dưới `lg`.
- `/history` hiện phiên Luyện tập + lọc; trang GV KHÔNG đổi. Ghi chú (n) khớp số thẻ ở `/vocab?exam=`.
- `verify:offline` (CI) + `verify:all` xanh; runbook đủ thứ tự/lý do/smoke/rollback; CLAUDE.md khớp hành vi.

## Risk Assessment
| Rủi ro | K/T | Giảm thiểu |
|---|---|---|
| Luyện tập lọt vào "Điểm cao nhất"/trang GV | Thấp/TB | `history-feed` test; bảng GV không đổi |
| Deploy sai thứ tự → 500 | TB/Cao | runbook: `db push` trước function, frontend sau |
| Panel thu gọn làm vỡ lưới hub | Thấp/Thấp | ảnh 1024/1440 hai trạng thái |

## Security Considerations
- Số ghi chú qua function `vocab` (studentId từ token). Docs không URL prod/ref/email/tên học viên (repo PUBLIC).

## Rollback
- `vercel rollback`; tài liệu revert cùng commit.

## Kết quả
- **Bước 1–4 xong (2026-12-24)**; bước 5–9 (package.json, verify:all, docs, CLAUDE.md, plan, checklist cuối) CHỜ 08 + 09.
- Tạo: `history-feed.ts`, `history-panel-collapse-store.ts`, `use-vocab-exam-counts.ts`, `components/{history-panel,history-feed-item,
  feed-mode-tabs,student-activity-list}.tsx`, `vocab/components/vocab-exam-chip.tsx`, `scripts/verify-history-feed.ts` (22 phép thử).
  Sửa: hub view, `routes/history.tsx`, `exam-practice-history.tsx`, `routes/vocab.tsx`, `vocab-{api,types}`, `use-vocab-list`,
  `exam-activity.ts` (chỉ `export isOpenSession`). Xoá `recent-history-panel.tsx` (không còn import).
- Lệch plan: `id="lich-su"` ĐÃ có sẵn ở `exam-info-tab.tsx` (không thuộc sở hữu) → giữ nguyên, cuộn-theo-hash đặt trong
  `exam-practice-history.tsx` bằng ref của chính nó. Lượt thi chưa nộp chỉ vào số "Đang dở", không hiện trong danh sách.
  Khi lọc `/vocab?exam=` ẩn thanh đếm theo bộ (số đó là của bộ, không phải của đề). Dark mode đang tắt (`DARK_MODE_ENABLED=false`) nên
  kiểm bằng ép class `dark`.
- Kiểm tay headless (dữ liệu tạm đã xoá): panel 1024/1440 + thu gọn giữ qua F5 + lọc 3 nút + Tiếp tục → `/practice/:id/study?parts=`
  + ẩn dưới lg; `/history` + `?mode=test|study`; Ghi chú (2) → `/vocab?exam=` đúng 2 thẻ, chip + bỏ lọc + kết hợp `q`; `#lich-su` cuộn;
  dark. Ảnh: scratchpad `phase-10-shots/`.
- **Bước 5–9 xong (2026-12-24).** `package.json`: `verify:offline` thêm `verify:exam-activity`, `verify:study-session-logic`,
  `verify:home-goals`, `verify:history-feed`; `verify:all` thêm `test:study-mode`, `test:student-home-progress`, `verify:practice-study`,
  `verify:wrong-questions`; `verify:all:remote` thêm hai `test:*:remote`. Chạy nhẹ (tester chạy bản đầy đủ sau): typecheck 0, lint 0 lỗi,
  `verify:offline` 0, `test:study-mode` 51/51, `test:student-home-progress` 13/13, `verify:practice-study` 0, `verify:wrong-questions` 0,
  `verify:student-bundle` 0. KHÔNG chạy `verify:all`.
- Docs: `docs/deployment.md` mục "Chế độ Luyện tập + trang chủ mới" (thứ tự db push → function → frontend, smoke, rollback; 17 → 18
  function). `CLAUDE.md`: §2 #8, §4 (4 bảng + lý do bảng riêng + "Luyện tập không vào điểm/H3/trang GV"), §7 (route `/study` `/wrong`
  không chặn rời trang), §8 (cổng thứ 4 `practice-study`, `wrong`, `/history` có phiên Luyện tập).
- Kiểm tay headless thêm: quét 9 route × 375/1024/1440 với học viên tạm (đã xoá): không tràn ngang, không lỗi console/pageerror.
- CÒN LẠI cho user (chưa tick): Telex + phím Alt ở màn study; thiết bị thật (iOS/Android) cho player + dialog; ẩn một đề rồi kiểm
  Tiếp tục bị chặn; chạy lệnh remote ở runbook trên máy cá nhân.
- Docs impact: major (schema + cổng đáp án mới) — đã cập nhật.

### Bố cục hub v2 theo ảnh mẫu (2026-12-24)
- Card đề: ô tiến độ (vòng % hoặc tròn tích xanh khi xong) + 1 dòng đậm + thanh tiến độ + chevron, cả ô link tới trang đề; pill Chưa làm / Đang làm (hổ phách) / Đã hoàn thành (tích xanh); hàng link nhỏ giữ nguyên. Cách đếm G1 giữ nguyên (`exam-card-progress.ts`).
- 2 nút/card: Thi thử + Bắt đầu luyện tập | Thi thử + Tiếp tục luyện tập (đặc) | Xem kết quả + Luyện lại (mở dialog đúng tab). `ExamLatest` thêm `attemptId` để "Xem kết quả" → `/history/:id`.
- Cột phải thay panel thu gọn: "Tổng quan luyện đề" (đếm theo card, chỉ đề đang hiện) + "Lịch sử gần đây" (4 mục, không tab lọc, không thu gọn). Dưới `lg` chỉ hiện Tổng quan gọn ở đầu trang.
- `practice-hub` thêm `totalAll` + `visibleExamIds` (không phụ thuộc lọc/trang); xoá `history-panel` + store thu gọn.
