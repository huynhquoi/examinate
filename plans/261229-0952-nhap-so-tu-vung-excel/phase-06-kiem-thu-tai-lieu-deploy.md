---
phase: 6
title: "Kiểm thử, tài liệu, deploy"
status: code-complete
effort: 3h
---

# Phase 6 — Kiểm thử, tài liệu, deploy

## Context Links
- [CLAUDE.md](../../CLAUDE.md) · [deployment.md](../../docs/deployment.md)

## Overview
Đưa test mới vào bộ kiểm tra chung, cập nhật tài liệu, viết hướng dẫn deploy và nhập 7 file.

## Requirements
- `package.json`: test mới vào `verify:all`, `verify:all:remote`; test parser vào `verify:offline`.
- `verify:rls`, `verify:client-key`, `schema-invariants`: hai bảng mới nằm trong danh sách cấm client.
- CLAUDE.md: §2 NEVER #5 (route sổ, sổ không qua cờ `is_disabled` của đề), §4 (hai bảng mới, `source_kind = 'book'`, trần chỉ tính từ tự thêm,
  "đã học" = `reps > 0`).
- `docs/deployment.md`: mục mới sau "Sổ ghi chú giáo viên".

## Implementation Steps
1. Ghép script, chạy `verify:all` ở local. Không `db:reset` khi chưa hỏi.
2. Review code, sửa, chạy lại.
3. Cập nhật tài liệu.
4. Runbook deploy (máy cá nhân):
   1. `supabase migration list`: chỉ còn `20261231090000`, `20270101090000` (và `20261230090000` nếu sổ ghi chú chưa lên).
   2. `supabase db push` → deploy `vocab-books`, `vocab`, `edit-exam` → `vercel --prod` → `verify:all:remote`.
   3. Nhập thử MỘT file, xem thời gian chạy và log function, rồi mới nhập 6 file còn lại.
   4. Kiểm bằng tài khoản học viên: học vài từ, ôn, ẩn/hiện sổ.
5. Đường lùi: ẩn các sổ là học viên hết thấy. Không cần gỡ migration; nếu lùi function thì thẻ `book` đã có sẽ hiện ở "Chưa phân loại".

## Related Code Files
- Sửa: `package.json`, `CLAUDE.md`, `docs/deployment.md`, `scripts/verify-{rls,client-key-lockdown}.ts`

## Todo
- [x] `verify:all`  - [x] Review  - [x] CLAUDE.md  - [x] deployment.md

## Success Criteria
- `verify:all` xanh; `git status` không có file `.xlsx`; 7 sổ có trên prod với số từ khớp.

## Risks
- Giữa `db push` và deploy function, bản `vocab` cũ vẫn chạy: migration chỉ thêm và nới, nên bản cũ không hỏng.
- Nghĩa và mẹo phần lớn do AI viết → đọc lướt vài chục từ mỗi file TRƯỚC khi nhập (sổ mới hiện ngay); phát hiện sau thì sửa trong Excel rồi nhập lại.

## Security
Quét secret trước khi commit; không ghi URL production hay project ref vào tài liệu.

## Next Steps
Nhập 7 sổ, theo dõi vài ngày đầu.
