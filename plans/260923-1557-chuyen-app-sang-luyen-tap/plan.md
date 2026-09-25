---
title: "Chuyển app từ thi thử sang luyện tập"
description: "Gỡ hẳn chế độ thi, một cờ is_disabled, tag + hub phân trang, trang đề + tab đáp án, đo thời gian + full test 120', trang kết quả mới, dictation lưu lượt, trang học viên cho GV."
status: implemented-locally-remote-pending
priority: P1
effort: "34h"
branch: feat/practice-pivot
tags: [pivot, practice, supabase, edge-functions, frontend, dictation, teacher]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-09-23
---

# Chuyển app từ "thi thử" sang "luyện tập"

**Nguồn quyết định (ĐÃ CHỐT, không mở lại):** [brainstorm](../reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md)
— mã A1–A4, B1–B4, C1–C5, D1–D3, E1 trích dẫn trong mọi phase. **Luật:** [CLAUDE.md](../../CLAUDE.md)
(bản thi — phase 01 viết lại), `~/.claude/rules/development-rules.md` (file < 200 dòng, kebab-case).

## Trục chung — đọc trước mọi phase

1. **LOCAL trước.** Mọi phase xong khi `npm run db:reset` + verify local xanh. Remote (db push,
   functions deploy/delete, vercel) gom vào mục "Triển khai remote (hoãn)" cuối mỗi phase.
2. **Migration MỚI, không sửa file cũ.** Timestamp dự kiến: 01 `20260924…`, 02 `20260925…`,
   03 `20260926…`, 04 `20260927…`, 05 `20260928…`. **Đặt lại timestamp = giờ merge** nếu 04 merge
   trước 03 (`db push` từ chối migration cũ hơn bản đã áp).
3. **§7 giữ nguyên:** TanStack Query chỉ trong `/teacher` — canh bởi `verify:student-bundle`.
4. **Row cap 1000:** mọi truy vấn cắt ngang nhiều đề trên bảng cấp-câu → RPC gộp/phân trang
   (`verify:row-cap`). Danh sách lượt có thể lớn → phân trang server-side.
5. **Route mới = sửa breadcrumb config** (`student-breadcrumbs.ts` / `teacher-breadcrumbs.ts`) + `verify:breadcrumbs`.
6. **Commit:** conventional, KHÔNG `Co-Authored-By`, không dấu vết AI (CLAUDE.md §11).

## Phases

| # | Phase | Effort | Hard dep | Trạng thái |
|---|-------|--------|----------|-----------|
| 00 | [Deploy bản vá practice-hub](phase-00-deploy-practice-hub-fix.md) | 0.25h | token mới | ✓ Deployed prod 2026-09-24 |
| 01 | [Gỡ chế độ thi + `is_disabled` + CLAUDE.md](phase-01-go-che-do-thi-va-is-disabled.md) | 9h | — | ✓ Done local (440abbe) |
| 02 | [Tag + hub phân trang + trang đề + tab đáp án](phase-02-tag-hub-trang-de-dap-an.md) | 8h | 01 | ✓ Done local (a012bbb) |
| 03 | [Thời lượng + full 120' + trang kết quả](phase-03-thoi-luong-full-test-trang-ket-qua.md) | 7h | 02 | ✓ Done local (ff5110d) |
| 04 | [Dictation: đục cố định, `[từ]`, nộp + lưu + lịch sử](phase-04-dictation-luu-luot.md) | 6h | 01 (+ sau 02) | ✓ Done local (98f5171) |
| 05 | [Trang học viên cho GV](phase-05-trang-hoc-vien-gv.md) | 4h | 03 + 04 | ✓ Done local (2ed3ecc) |

## Đồ thị phụ thuộc

```
00 (độc lập, có thể đi cùng đợt remote của 01)
01 ──> 02 ──> 03 ──┐
          └──> 04 ──┴──> 05
```

- **04 phụ thuộc cứng 01**, nhưng PHẢI bắt đầu sau khi 02 merge: 02 sửa `practice-hub` contract
  + `dictation-exam-picker.tsx`/`use-dictation-flow.ts` (dictation liệt kê đề qua hub). Sau 02,
  **03 ∥ 04 chạy song song an toàn** — bảng sở hữu file ở phase 03/04 không giao nhau.
- **05 cần cả 03** (trang kết quả tái dùng) **và 04** (bảng `dictation_attempts`).
- File chung dạng append-only giữa 03/04: `package.json` (scripts), `CLAUDE.md` (§10). PR sau rebase.

## Đường lùi

Mỗi phase = 1 PR, revert ngược thứ tự. DB: migration phase 01 XOÁ dữ liệu thi (A1, chấp nhận) —
revert code KHÔNG đem bảng thi về; lùi DB = migration forward-fix. Phase 02–05 thêm bảng/cột
(additive) → revert = migration `drop` tương ứng, không đụng dữ liệu cũ.

## Đo thành công (toàn plan)

1. Không còn route `/t/`, `/j/`, function/bảng/cron thi: `grep -rn "exam_attempts\|exam_links\|start-attempt\|join-exam" src supabase/functions scripts` = 0.
2. `npm run db:reset && npm run build && npm run lint && npm run verify:offline && npm run verify:all` xanh sau MỖI phase.
3. Tạo đề → HS thấy ngay; bật `is_disabled` → biến khỏi hub + trang đề + dictation (lượt đã nộp vẫn xem lại được).
4. Hub > 20 đề: lọc tag + tìm tên + trang 2 đúng; full test tự nộp ở 7200s; thời lượng đúng kể cả khi mở lại lượt dở.
5. Dictation: group có `[từ]` → đúng các ô đó; group không đánh dấu mở 2 lần cùng bộ ô; nộp → có lượt trong lịch sử.
6. GV bấm tên HS → thấy mọi lượt luyện tập + dictation, mở chi tiết từng lượt.

## Câu chưa giải quyết

- Không có câu mở từ brainstorm. Các lựa chọn planner tự chốt (có lý do) ghi ở Key Insights từng phase:
  thời lượng do client báo + server kẹp (03), `dictation_template` cột riêng (04), `/history` giữ nguyên (02).
