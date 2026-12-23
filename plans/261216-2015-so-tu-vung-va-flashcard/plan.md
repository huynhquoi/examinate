---
title: "Sổ từ vựng và flashcard FSRS"
description: "Học viên bôi đen từ ở màn xem lại (hoặc thêm tay) để lưu vào sổ từ kèm 1 câu ngữ cảnh, xếp vào bộ từ tự đặt, rồi ôn bằng flashcard lịch FSRS-6 chạy phía server."
status: completed
priority: P2
effort: 23.5h
branch: feat/vocab-flashcard
tags: [feature, frontend, backend, database]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-16
---

# Sổ từ vựng và flashcard FSRS

## Overview

Lõi giá trị (không phải Anki kém hơn): **bôi đen từ ngay trong câu TOEIC/transcript ở màn XEM LẠI → lưu kèm 1 câu
ngữ cảnh + đường về đề gốc**, xếp vào **bộ từ** học viên tự đặt tên. Ôn bằng FSRS-6 (`ts-fsrs@6.0.1`) trong Edge
Function, client chỉ gửi rating.
- Quyết định D1–D5: [brainstorm](../reports/brainstorm-261216-1958-so-tu-vung-va-flashcard.md). API v6, cột DB, bôi
  đen mobile: [research](../reports/researcher-261216-1958-ts-fsrs-va-boi-den-mobile.md).
- Luật: [CLAUDE.md](../../CLAUDE.md) §2 (NEVER #1, #2, #5, #7), §4, §7, §11. File < 200 dòng, kebab-case, comment
  tiếng Anh MỘT dòng. Commit conventional, KHÔNG `Co-Authored-By`. Repo PUBLIC: fixture tên placeholder.

## Trục chung

1. Hai bảng `vocab_decks` + `vocab_cards` (RLS deny-all, chỉ `service_role`) + một Edge Function `vocab` (action
   trong body). `studentId` CHỈ từ `identityToken`; thẻ/bộ của em khác → 403 gộp `rejectIdentity()`.
2. Mỗi thẻ thuộc ĐÚNG MỘT bộ hoặc "Chưa phân loại" (`deck_id` null). Từ unique theo học viên trên MỌI bộ → một lịch
   FSRS mỗi từ. Bộ cùng chủ với thẻ được DB bảo đảm (FK kép), không chỉ kiểm ở function.
3. `vocab` KHÔNG BAO GIỜ đọc `questions`/`question_groups`: câu ngữ cảnh là SNAPSHOT client gửi (§8).
4. Sổ từ KHÔNG qua cổng `is_disabled` (như `/history`): đề ẩn/xoá chỉ ẩn link "Mở đề", snapshot vẫn hiện.
5. FSRS chỉ ở server; `ts-fsrs` không vào bundle học viên (guard `verify:student-bundle`).
6. Bôi đen chỉ sống trong `PracticeShell` (`VocabCaptureProvider`); trang GV dùng lại component nhưng trơ.
7. Local KHÔNG `db:reset`: `npx supabase migration up`. Remote (`db push`, deploy, `vercel`) = lệnh cho user chạy.

## Phases

| Phase | Effort | Phụ thuộc | Status |
|---|---|---|---|
| [01 Backend sổ từ](phase-01-backend-so-tu.md) | 7h | — | Completed |
| [02 Lưu từ và trang sổ từ](phase-02-luu-tu-va-trang-so-tu.md) | 10h | 01 | Completed |
| [03 Ôn flashcard FSRS](phase-03-on-flashcard-fsrs.md) | 6.5h | 02 | Completed |

## Dependencies

- 01 → 02 → 03 tuần tự (02 dùng hợp đồng API của 01; 03 dùng route/API client của 02) → không tranh file.
- Deploy remote CHƯA làm: một đợt duy nhất từ máy cá nhân theo `docs/deployment.md` mục "Sổ từ", sau khi runbook B2 ổn định.
- Phase 02 chỉ xong khi user báo kết quả QA trên iPhone Safari + Android Chrome thật (qua IP LAN).
- Thư viện mới DUY NHẤT: `npm:ts-fsrs@6.0.1` (specifier Deno inline, pin chính xác), không vào `package.json`.
- Postgres ≥ 15 cho `on delete set null (deck_id)`: local `major_version = 17`; runbook kiểm remote trước `db push`.

## Cross-Plan Dependencies

- Không plan đang mở nào chạm file của plan này → `blockedBy: []`, `blocks: []`.
- **Deploy MỘT đợt, CHỈ SAU KHI backlog B2 ([261208-1612](../261208-1612-chuyen-media-sang-backblaze-b2/plan.md),
  PR #5/#6/#8/#9) đã lên prod VÀ ổn định** (runbook ở phase 03).

## Đo thành công

- `npm run verify:offline` + `npm run verify:all` xanh local; `npm run verify:all:remote` xanh sau deploy.
- Máy thật: bôi đen ở tab Đáp án, `/history/:id`, kết quả + lịch sử dictation → chọn bộ → thẻ hiện đúng bộ ở `/vocab`.
- Trang GV xem lượt học viên: bôi đen KHÔNG hiện thanh "Lưu từ".
- Xoá bộ → thẻ về "Chưa phân loại", giữ nguyên lịch FSRS. `/vocab/review?deck=` chỉ ôn thẻ của bộ đó.
- Bấm đúp nút chấm → đúng 1 lần chấm (lần 2 nhận 409).
- Sau 2–4 tuần: số em ≥ 10 thẻ; số em ôn ≥ 3 ngày/tuần (`last_review_at`); tỉ lệ thẻ trống nghĩa (cao → làm AI).

## NOT in scope

- AI gợi ý nghĩa (D2/D5); GV xem sổ từ học viên (D4).
- Bảng review log / optimizer FSRS; trần thẻ mới/ngày, trần lượt ôn/ngày (YAGNI).
- Bôi đen ở màn ĐANG LÀM (`/practice/:id/do`, `/dictation/:id/:groupId`) và trên ảnh đề.
- Thẻ thuộc nhiều bộ, bộ lồng nhau, chia sẻ bộ giữa học viên, tạo bộ ngay trong hộp lưu từ.
- Lemma hoá (run/ran là 2 thẻ), ôn offline, nhắc ôn qua thông báo, xuất/nhập Anki.
