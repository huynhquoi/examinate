# Route lồng nhau luyện tập/dictation + .vercelignore bảo mật

**Ngày**: 2026-09-29 15:30
**Trạng thái**: PR #3 merged, PR #4 ready for review, security incident fixed

## Đã làm gì

**PR #3 (merged 2026-09-29):** GV danh sách đề dạng bảng (Tên/Trạng thái/Ngày tạo/Tag inline add-remove qua modal/menu 3 chấm). Tìm kiếm + multi-tag AND filter (không OR), "Sửa" dồn vào menu.

**PR #4 (ready review):** Route lồng nhau `/practice/:examId/:partOrAction` và `/dictation/:groupId/:action` để escape URI khi tập trung vào một part/group, dùng `createBrowserRouter` + `useBlocker` thay `Prompt`. Leave-attempt modal + `beforeunload` chặn F5/đóng tab lúc đang làm, không breadcrumb hay nút back. Tất cả verify ✅, reviewer 8/10, medium finding (RPC query-only được bypass guard) đã fix. **Manual browser checklist (phase 03) chưa thực hiện — chặn merge.**

## Sự cố bảo mật

**Incident:** Vercel CLI (`vercel --prod`) chỉ đọc `.vercelignore`, KHÔNG dùng `.gitignore`. Repo không có `.vercelignore` nên 8 lần deploy lên prod tải **TOÀN BỘ** `.env`, `.env.db-remote`, `.env.remote` (chứa `SUPABASE_SERVICE_ROLE_KEY`, DB URL, exam template files) lên Vercel deployment source. Không bị public-serve (SPA rewrite; `/_src` yêu cầu login Vercel) nhưng source vẫn lịch sử sống trên Vercel server.

**Fix:** Whitelist `.vercelignore` trên main, verify `GET /v6/deployments/{id}/files` không còn file bí mật. Xoá 8 deployment cũ. User chọn **không** rotate secret ngay (site chưa dùng bởi ai khác), sẽ rotate `SUPABASE_ACCESS_TOKEN` sau.

**Bài học:** `gitleaks`/`.gitignore` chỉ bảo vệ Git, không bảo vệ CLI upload path. Bao quanh bằng cấu trúc, không kỷ luật.

## Kế tiếp

1. PR #4: thực hiện manual browser checklist (part 1–7, dictation, resume session) rồi merge
2. Rotate `SUPABASE_ACCESS_TOKEN` sau
3. CI/CD setup (GitHub Actions) để tránh manual deploy + token ở `.env` cục bộ
