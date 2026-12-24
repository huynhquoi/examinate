# Phase 06 — Nền ấm, card đề mới, dialog "Chọn chế độ" (E1–E5, G1–G3 phần hiển thị)

## Context Links
- [plan.md](plan.md) "Decisions đợt 2/3" · ảnh mẫu user (chỉ mượn bố cục, KHÔNG chép chữ/thương hiệu, KHÔNG đưa ảnh vào repo)
- Token: `src/index.css` (`:root` dòng 49–85; `.dark` giữ nguyên) · `Card` `src/components/ui/card.tsx`
- Card/hub: `src/features/practice/components/{exam-card,practice-hub-view,full-test-confirm-dialog,exam-info-tab,practice-exam-detail}.tsx`,
  `exam-progress.ts`, `exam-capabilities.ts`, `practice-history-{api,types}.ts`, `use-practice-history.ts`
- Nơi dùng card: `src/features/dictation/components/dictation-exam-picker.tsx`, `src/features/home/components/home-exam-shelves.tsx`
- Số câu theo Part: `PART_SPEC[p].count` (`src/lib/toeic-constants.ts`, cấu trúc đề khoá cứng §3/§5) → 0 request thêm
- Hợp đồng `studySessions` + đường dẫn route mới: phase 07 (backend) / 08 (route) — mục Architecture dưới

## Overview
- Priority P2 · Done 2026-12-24 · 8h · phụ thuộc: 01–05 ĐÃ commit · song song 07 (frontend ↔ backend, file rời).
- Nền `#fbfaf9` toàn app, card trắng viền ấm; card đề mới (pill, ô hoạt động gần nhất có vòng %, hàng link, nút
  Tiếp tục/Thi thử/Luyện tập); dialog "Chọn chế độ" 2 tab thay `FullTestConfirmDialog`; trang đề đổi 2 card → 2 nút;
  `/dictation` + kệ trang chủ dùng vỏ card mới.

## Key Insights
- Hub ĐÃ có `usePracticeHistoryList(null)` → toàn bộ ô hoạt động/pill/Tiếp tục/Lịch sử(n) tính THUẦN từ `attempts` +
  `studySessions` (field mới, phase 07) bằng module `exam-activity.ts`. Function cũ chưa có field → `[]`, card vẫn đúng
  với dữ liệu Thi thử.
- `describeExamProgress` trả "Gần nhất: …" — không khớp pill mới → mọi nơi gọi (hub, `student-home.tsx`) chuyển sang
  `summarizeExamActivity`; `summarizeExamProgress`/`describeExamProgress` xoá nếu grep không còn import (giữ
  `attemptScoreText`/`attemptScopeLabel` — panel + bảng lịch sử còn dùng).
- Tab Luyện thi = đúng hành vi hiện tại: full → `/do${buildPracticeDoSearch(null,null)}`; theo Part → `/setup?parts=`
  (preset giờ giữ ở bước setup). Cảnh báo 4 dòng của `FullTestConfirmDialog` chuyển vào thẻ Full test → xoá file đó.
- Link Luyện tập/Tiếp tục/Câu sai trỏ tới route của phase 08 (`/practice/:id/study?parts=`, `/practice/:id/wrong`)
  → giữa commit 06 và 08 các link này 404 TRONG NHÁNH (không deploy riêng) → test tay Luyện tập sau khi 08 merge.
- Không có `Dialog`/`Tabs` trong `ui/` → radix `Dialog` trực tiếp (khuôn `sheet.tsx`); tab phân đoạn tự viết
  (`role=tablist`, `aria-selected`), KHÔNG đổi `TabBar` dùng chung.
- Module thuần (`exam-activity.ts`) import TƯƠNG ĐỐI để `tsx` chạy offline.

## Requirements
**E1 token (chỉ `:root`)**: `--background #fbfaf9` · `--card`/`--popover` trắng · `--border`/`--input` xám ấm (~`#e9e6e2`)
· `--muted`/`--secondary`/`--accent` xám ấm nhạt (~`#f4f2ef`) để ô xám trong card + tab phân đoạn hiện rõ trên nền
trắng (planner chốt — xem plan). Chụp 6 màn (hub, trang đề, làm bài, kết quả, GV danh sách đề, GV sửa đề) trước/sau.
**E2+G1 card** (`rounded-[20px]`, viền `border`, `p-5`): hàng 1 tiêu đề (`Link` → `/practice/:id`, đậm) + pill phải
(Chưa làm muted · Đang làm accent-pink-soft · Đã xong success-soft); hàng 2 meta icon `FileText` "N câu" + `Clock`
"120 phút" (chỉ khi `canStartFullTest`); ô `bg-muted rounded-2xl` (cũng là `Link` → `/practice/:id`): vòng % + 2 dòng:
| Hoạt động gần nhất (mới hơn thắng) | Vòng | Dòng 1 | Dòng 2 |
|---|---|---|---|
| Phiên Luyện tập | done/total, nhãn "17% · đã làm" | "Luyện tập · Part 1" | "1/6 câu · Hôm nay" |
| Thi thử full đã nộp | score/990, nhãn điểm | "Thi thử · Full test" | "785/990 · Hôm qua" |
| Thi thử part đã nộp | đúng/tổng | "Thi thử · Part 5" | "24/30 câu đúng · 20/12" |
| Không có | vòng nét đứt + icon Play | "Bạn chưa làm đề này" | "Thi thử để biết điểm hiện tại" |
Ngày: Hôm nay / Hôm qua / dd/MM (giờ máy). Pill "Đang làm" = phiên Luyện tập mở còn câu HOẶC lượt Thi thử chưa nộp;
"Đã xong" = có hoạt động, không gì dở. **G3 hàng link** (ẩn khi `links` vắng hoặc Lịch sử = 0 và Ghi chú = 0): "Lịch sử
(n)" → `/practice/:id#lich-su` · "Câu sai" → `/practice/:id/wrong` · "Ghi chú (n)" → `/vocab?exam=:id` (chỉ hiện khi
có `noteCount` — phase 10 cấp). n Lịch sử = lượt Thi thử đã nộp + phiên Luyện tập của đề (trên list ≤ 200). **G2 nút**:
"Tiếp tục" (đặc, tone success, `Play`) CHỈ khi phiên Luyện tập MỚI NHẤT của đề còn câu → thẳng `/practice/:id/study
?parts=` (không dialog); "Thi thử" (viền success, `Trophy`) → dialog tab Luyện thi; "Luyện tập" (viền primary,
`Pencil`) → dialog tab Luyện tập. Card không còn tag/Nghe-Đọc badge. Không lồng phần tử tương tác.
**E3 dialog** "Chọn chế độ" (radix Dialog, phụ đề tên đề, nút X, `max-w-xl`, cuộn trong thân): tab "Luyện thi"/"Luyện tập".
- Luyện thi: thẻ "Full test (N câu)" + mô tả + chip "120 phút"/"N câu" + 4 dòng cảnh báo cũ + "Bắt đầu"; không đủ Nghe+
  Đọc → nút disabled + lý do. Thẻ "Thi theo Part": hàng "Chọn tất cả N Part · tổng câu" + lưới checkbox Listening/
  Reading (Part có trong `exam.parts`, Nghe chỉ khi `hasListening`, số câu `PART_SPEC`) + "Bắt đầu" (disabled khi chưa
  chọn) → `/setup?parts=`.
- Luyện tập: khung info (chữ của mình: xem đáp án + giải thích ngay sau mỗi câu/nhóm; tiến độ được lưu, lần sau làm
  tiếp câu chưa làm) + cùng lưới Part (component dùng chung với tab kia) + "Bắt đầu" → `/practice/:id/study?parts=`.
  Slot tiến độ "x/y câu đã làm" + "Làm lại từ đầu": prop tuỳ chọn, phase 08 cấp.
**E4** trang đề: thẻ "Luyện theo part" + "Làm full test" ở `exam-info-tab` → hàng 2 nút Thi thử/Luyện tập mở cùng dialog.
**E5** `/dictation`: vỏ card (tiêu đề + meta "N câu" + MỘT nút "Nghe điền từ"; không pill/ô/link). Kệ trang chủ: card
hub đầy đủ trừ hàng link (`links` vắng) + dialog — phase 09 thiết kế lại trang chủ, giữ kệ.

## Architecture
```
practice-history list ─▶ { attempts, studySessions? }  (07 thêm field; 06 parse, mặc định [])
summarizeExamActivity(attempts, sessions) ─▶ Map<examId, ExamActivity{status, latest, resumeParts, historyCount}>
PracticeHubView ─ PracticeExamCard(exam, activity, links?) ─┬─ ExamCardShell (vỏ + tiêu đề + pill + meta)
                │                                           ├─ ExamActivityPanel ─ ProgressRing
                │                                           ├─ ExamCardLinks · ExamModeButtons
                └─ ExamModeDialog(exam, tab, onClose) ─┬─ ExamTestModeTab ─ PartCheckboxGrid
                                                       └─ StudyModeTab(progress?, onReset?) ─ PartCheckboxGrid
```
Hợp đồng `StudySessionRow` (snake_case như attempts): `session_id, exam_id, exam_title, parts, total_count, done_count,
correct_count, created_at, last_activity_at, closed_at`. Phiên "dở" = `closed_at null && done_count < total_count`.

## Related Code Files (sở hữu)
**Tạo:** `src/components/progress-ring.tsx` · `src/features/practice/exam-activity.ts` (thuần: `summarizeExamActivity`,
`relativeDayLabel`, `studyScopeLabel`) · `scripts/verify-exam-activity.ts` · `src/features/practice/components/
{exam-card-shell,practice-exam-card,exam-activity-panel,exam-card-links,exam-mode-buttons,exam-mode-dialog,
exam-test-mode-tab,study-mode-tab,part-checkbox-grid}.tsx`
**Sửa:** `src/index.css` · `practice-history-types.ts` (+`StudySessionRow`, `PracticeHistoryList.studySessions`) ·
`practice-history-api.ts` (parse, mặc định `[]`) · `use-practice-history.ts` (state ready kèm `studySessions`) ·
`exam-card.tsx` (giữ `ExamCardGrid`, xoá `ExamCard` cũ) · `practice-hub-view.tsx` · `routes/practice.tsx` ·
`exam-info-tab.tsx` · `practice-exam-detail.tsx` · `practice-exam-index.tsx` · `dictation-exam-picker.tsx` ·
`home-exam-shelves.tsx` · `routes/student-home.tsx` (chỉ truyền activity + điều hướng)
**Xoá:** `full-test-confirm-dialog.tsx` · **Không đụng:** `supabase/**`, `package.json`, `CLAUDE.md`, `docs/`, `app.tsx`.

## Implementation Steps
1. Token `:root` + ảnh 6 màn trước/sau (scratchpad). Dark mode: `verify:dark-mode-isolation` xanh.
2. `exam-activity.ts` + `verify-exam-activity.ts` (`npx tsx`): chọn mới hơn giữa lượt nộp/phiên; full vs part; phiên
   đóng không Tiếp tục; lượt chưa nộp → "Đang làm" nhưng không Tiếp tục; historyCount; Hôm nay/Hôm qua/dd/MM quanh nửa đêm.
3. Types/API/hook `studySessions` (field vắng → `[]`).
4. `progress-ring` (SVG, `aria-label`, `tabular-nums`) + vỏ card + panel + links + nút; mỗi file < 200 dòng.
5. `part-checkbox-grid` + 2 tab + `exam-mode-dialog` (focus trap radix, Esc đóng, tab đầu theo nút bấm).
6. Hub, trang đề, `/dictation`, kệ trang chủ dùng card/dialog mới; xoá `full-test-confirm-dialog.tsx`.
7. `npm run typecheck && npm run lint && npm run verify:student-bundle && npx tsx scripts/verify-breadcrumbs.ts`.
   Test tay 375/1024/1440: card 1→2 cột, 3 nút xuống dòng gọn ở 375, dialog cuộn được trên mobile, full test ≤ 2
   thao tác, Thi theo Part → setup đúng parts. Ảnh gửi user duyệt (không commit).
8. Commit `feat: nền ấm, card đề mới và hộp thoại chọn chế độ`.

## Todo List
- [x] Từ review đợt 1: `use-dictation-segments-page.ts` giữ dữ liệu cũ khi tải (đã kiểm: đổi Part → không hiện "Đang tải…", focus chip giữ nguyên); thêm `identity.reportExpired` vào deps (`routes/dictation-parts.tsx` không cần sửa)
- [x] Token nền/card/viền + ảnh sau (ảnh trước: hub/trang đề, 3 cỡ × sáng/tối)
- [x] `exam-activity.ts` + verify offline
- [x] `studySessions` trong types/API/hook
- [x] Card mới (pill, ô hoạt động, link, 3 nút) + ring
- [x] Dialog 2 tab; xoá FullTestConfirmDialog
- [x] Trang đề 2 nút; `/dictation` + kệ trang chủ
- [x] typecheck/lint/student-bundle; test tay + ảnh (CHƯA kiểm bằng mắt: 2 màn GV danh sách đề/sửa đề, màn làm bài, màn kết quả — token đổi nhưng không chụp được; Tiếp tục/ô Luyện tập chỉ kiểm bằng `studySessions` giả chèn vào response, chưa có backend 07)

## Success Criteria (study-context)
- Nền light `#fbfaf9`, card trắng, dark không đổi. Card đúng bảng G1, pill 3 trạng thái, Tiếp tục chỉ khi phiên Luyện
  tập mới nhất còn câu, không thêm request (Network: 1 `practice-history` list ở hub).
- Dialog: Thi thử mở tab Luyện thi, Luyện tập mở tab Luyện tập; full/part đi đúng `/do` / `/setup?parts=`; full test
  disabled kèm lý do khi thiếu Nghe/Đọc. Trang đề dùng cùng dialog; `/dictation` card một nút.
- `verify-exam-activity` xanh; `verify:student-bundle` xanh.

## Risk Assessment
| Rủi ro | K/T | Giảm thiểu |
|---|---|---|
| Đổi token làm mờ chỗ dựa `bg-muted` cũ (GV) | TB/TB | ảnh 6 màn trước/sau; chỉnh token, không vá từng chỗ |
| Link 404 giữa 06 và 08 | Cao/Thấp | cùng PR, không deploy riêng; ghi rõ trong Kết quả |
| 3 nút chật ở 375 / kệ `w-72` | TB/Thấp | `flex-wrap`, Tiếp tục full hàng trên khi hẹp |
| Lịch sử(n) lệch khi > 200 lượt | Thấp/Thấp | chấp nhận, ghi chú |

## Security Considerations
- Chỉ dữ liệu của chính em (token). Không TanStack (§7). Không thêm bề mặt đọc đề; dialog chỉ điều hướng.

## Rollback
- `vercel rollback` (thuần frontend).

## Next Steps
- 08 cấp tiến độ/làm lại cho tab Luyện tập + route study/wrong; 10 cấp `noteCount`, panel, `/history`.

## Kết quả
- Check: typecheck 0, lint 0 lỗi (4 warning có sẵn), `verify-exam-activity` 0 (24 phép thử), `verify:student-bundle` 0, `verify-breadcrumbs` 0, `verify:dark-mode-isolation` 0.
- Tay (headless, 375/1024/1440): card 2 cột ở 1440, 1 cột ở 1024 (cột chính hẹp do panel lịch sử) và 375, không tràn ngang; dialog 375 cuộn trong thân (`overflow-y:auto`, cao 630/700); Thi thử mở tab Luyện thi, Luyện tập mở tab Luyện tập (cả hub lẫn trang đề); full test = 2 click → `/do`; Thi theo Part 1+5 → `/setup?parts=1,5`; Esc đóng; Tab 25 lần không thoát dialog; đề thiếu Nghe/Đọc → Bắt đầu disabled + lý do; hub chỉ 1 request `practice-history` (dev StrictMode nhân đôi như cũ).
- Ảnh: scratchpad `phase-06-shots/` (`before-*` hub/trang đề/GV, `after-*` hub 3 cỡ sáng/tối, dialog, trang đề, `/dictation`, trang chủ). Ảnh `before-teacher-*` chỉ là trang đăng nhập (không có tài khoản GV).
- Lệch phase: `StudySessionRow` ở `practice-history-types.ts` nhưng `PracticeHistoryList` nằm ở `practice-types.ts` (sửa ở đó); `routes/dictation-parts.tsx` không cần sửa; thêm `selectableParts`/`countQuestions` vào `exam-capabilities.ts`; hook `use-exam-mode-dialog.tsx` (không có trong danh sách) để hub/trang đề/kệ chủ dùng chung; dialog tự `navigate` nên route bỏ `onOpenExam/onStartFullTest`; thêm `id="lich-su"` ở trang đề cho link Lịch sử (n).
- Link `/study`, `/wrong`, `/vocab?exam=` 404 tới khi 08/10 merge (đúng dự kiến).
