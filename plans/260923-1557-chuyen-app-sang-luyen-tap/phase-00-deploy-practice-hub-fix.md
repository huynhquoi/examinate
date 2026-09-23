# Phase 00 — Deploy bản vá `practice-hub`

## Context Links

- [plan.md](plan.md) · [brainstorm](../reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md) (bài toán, dòng cuối)
- [debugger report — "TRẠNG THÁI TRIỂN KHAI"](../reports/debugger-260922-1700-practice-audio-khong-tai-duoc.md)
- Commit `5546ed7` (fix) · `68ed501` (docs) · migration `supabase/migrations/20260923090000_practice_hub_exam_parts.sql` (ĐÃ áp prod)

## Overview

- **Priority:** P1 · **Status:** ⏸ chờ token mới · **Effort:** 0.25h
- Còn đúng MỘT lệnh: deploy function `practice-hub`. Bị chặn vì `SUPABASE_ACCESS_TOKEN` trong `.env` trả 401.
- Prod hiện AN TOÀN, không nửa vời: hàm SQL mới có nhưng chưa ai gọi → 5/10 đề vẫn `parts=[]` như trước.

## Key Insights

- Không có code nào phải viết — code đã ở `main`.
- **Có thể gộp vào đợt remote của phase 01.** Nếu đợi tới lúc đó: deploy BẢN `practice-hub` của
  phase 01 (đọc `is_disabled`), KHÔNG phải bản hiện tại — bản hiện tại đọc `practice_enabled`, cột
  sẽ bị drop. Deploy riêng bây giờ thì bản phase 01 sẽ ghi đè sau, vô hại.
- Việc bảo mật độc lập (không chặn): đổi mật khẩu DB prod (lọt vào argv phiên trước) — việc của chủ dự án.

## Requirements

- Token mới: https://supabase.com/dashboard/account/tokens → cập nhật `SUPABASE_ACCESS_TOKEN` trong `.env` (gitignore), hoặc `npx supabase login`.

## Implementation Steps

1. Lấy token mới, cập nhật `.env`.
2. `npx supabase functions deploy practice-hub --project-ref qufximgmstophbdysilg`
3. Xác minh (dưới).

## Todo List

- [ ] Token mới trong `.env`
- [ ] Deploy `practice-hub`
- [ ] Xác minh 10/10 đề

## Success Criteria

- Gọi `practice-hub` bằng token định danh CÓ SẴN trong `practice_identity_tokens` (không tạo mới) →
  cả 10 đề trả `parts=[1,2,3,4,5,6,7]`, `hasListening=true`.
- Mở `/practice` trên prod → chọn một đề nhóm Test 7–10 → khối "Nghe" và "Đọc" hiện đủ.

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Deploy nhầm bản phase 01 lên trước khi migration 01 áp | Thấp | Cao (hub 500) | Deploy từ commit `main` hiện tại, hoặc chỉ deploy cùng/ sau `db push` của phase 01 |

## Security Considerations

- Token chỉ nằm trong `.env` (gitignore). Không truyền connection string có mật khẩu qua argv.

## Next Steps

- Độc lập với mọi phase. Nếu chưa có token khi phase 01 lên remote → làm cùng đợt đó (xem Key Insights).
