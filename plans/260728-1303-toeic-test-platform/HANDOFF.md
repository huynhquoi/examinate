# HANDOFF — đọc file này trước khi làm gì

Cập nhật: 2026-07-29 · Commit cuối: `4f88a3c`

Phase 01–04 **XONG**. Tiếp theo: **phase 05**.
`npm run verify:all` → exit 0, **11 suite**. Nếu nó không xanh thì dừng lại sửa trước khi viết code mới.

---

## 1. Môi trường — những thứ KHÔNG đoán được

| Thứ | Giá trị | Vì sao khác mặc định |
|---|---|---|
| Port Supabase local | **553xx** (api 55321 · db 55322 · studio 55323) | Máy này chạy project Supabase khác (`meeting-translation`) giữ dải 54321–54324. **Đừng tắt project đó.** |
| `psql` | `$(brew --prefix libpq)/bin/psql` — **trên host**, không phải trong container | Direct connection của Supabase là **IPv6-only**; container docker không có route IPv6, chỉ host tới được |
| Docker | OrbStack. Hay bị tắt → `orb start` (báo `timed out` nhưng **vẫn lên**, kiểm bằng `docker info`) | |
| `.env` | local stack, `VITE_SUPABASE_PUBLISHABLE_KEY` | |
| `.env.remote` | project remote (publishable key) | |
| `.env.db-remote` | `SUPABASE_DB_URL` — connection string có mật khẩu | Cả 3 file đều gitignore |

Remote project ref: `qufximgmstophbdysilg`

## 2. BẪY sẽ làm mất thời gian nếu không biết

**Sửa code trong `supabase/functions/` → PHẢI `docker restart supabase_edge_runtime_examinate`.**
`per_worker` hot reload không nhận thay đổi đáng tin. Đã mất một lượt debug một bug đã sửa xong.

**Bảng mới trong migration → phải `revoke all ... from anon, authenticated, service_role`** rồi mới grant lại.
Supabase cấp sẵn TRUNCATE cho cả ba role, và `grant select,insert,update,delete` **không** thu hồi nó. RLS không áp dụng cho TRUNCATE. Lỗi này đã xảy ra **hai lần**; drift-check trong `test:schema` bắt được cả hai.

**`{ count: 'exact', head: true }` → số đếm ở `count`, KHÔNG ở `data`** (`data` luôn `null`).

**Signed URL: luôn trả đường dẫn TƯƠNG ĐỐI**, client ghép base URL của mình.
`SUPABASE_URL` mà Edge Function nhận ở local là `http://kong:8000` (hostname nội bộ Docker) → URL đầy đủ không resolve được ở máy học sinh. Trên hosted thì vô tình đúng, nên bug chỉ lộ ở local.

**Deno dùng `npm:@supabase/supabase-js@2`**, KHÔNG dùng `jsr:` (JSR trả 403 do Cloudflare bot-protection, dù tài liệu Supabase ghi `jsr:`).

**Fixture test chứa chuỗi hình-dạng-secret phải sinh tại RUNTIME**, không hardcode — hook gitleaks sẽ chặn commit. Nhưng khi muốn test rằng luật gitleaks *bắt được*, literal phải LIỀN MẠCH (nối chuỗi thì regex không khớp).

## 3. Lệnh hay dùng

```bash
npm run db:start          # OrbStack phải chạy trước
npm run db:reset          # migration + seed.sql (GV: gv@examinate.local / examinate-dev)
npm run verify:all        # 11 suite, PHẢI exit 0
npm run verify:all:remote # 4 suite chạy được trên remote

npm run dev               # → .env       (local)
npm run dev:remote        # → .env.remote

npm run gen:template      # sinh templates/exam-template.xlsx (không commit, *.xlsx bị gitignore)
npm run import:exam -- de.xlsx --media <dir> --title "..."
```

Attempt test cố định sau `db:reset`: token `00000000-0000-4000-8000-0000000000ff`
→ `http://127.0.0.1:5173/t/00000000-0000-4000-8000-0000000000ff` (đề Reading-only 3 câu Part 5)

## 4. Đã lệch khỏi CLAUDE.md — đã áp dụng, đừng "sửa lại"

1. **`exam_audio_parts`** (PK `exam_id, part`) thay cho `audio_url` trên `question_groups`. §6 cắt audio theo part, không theo group. Đã bỏ 2 cột khỏi `question_groups`.
2. **`questions` có `exam_id` + `part`** ràng buộc bằng composite FK → biến "trùng số câu" và "sai dải part" thành điều không thể ở tầng DB.
3. **Cột `answer_check`** trong Excel — nhập đáp án lần 2 độc lập. Biện pháp DUY NHẤT bắt được lỗi sai đáp án.
4. **`grade_attempt` là plpgsql**, không viết trong Edge Function — `submit-attempt` và cron cùng gọi một hàm (phase 06).
5. **`[auth.email] enable_signup` phải để `true`** — nó map tới `GOTRUE_EXTERNAL_EMAIL_ENABLED`, đặt `false` thì GV **không đăng nhập được**. Cờ chặn signup là `[auth] enable_signup`.
6. **TanStack Query CHỈ trong subtree `/teacher`** — trang thi dùng `fetch` thuần, vì nguồn sự thật của đáp án là localStorage.
7. **`fetchExamForClient()` là cửa duy nhất** đọc đề cho client; nó không nhận tham số danh sách cột. Đừng thay bằng hằng số `SAFE_QUESTION_COLUMNS` — hằng số có thể bị bỏ qua.

## 5. Đang CHẶN — cần user

| Việc | Chặn gì |
|---|---|
**CSV `score_conversion`** từ sách nguồn | Phần chấm điểm của phase 06. Nạp: `npx tsx scripts/import-score-conversion.ts <csv>`. Template: `templates/score-conversion-template.csv` |
Nhập 1 đề THẬT vào Excel | Chỉ để dùng thật; phase 05–07 test được bằng fixture |
Đổi mật khẩu DB | Sau khi không cần chạy migration nữa |
Deploy Edge Function | Cần PAT — xem phase-01 → "Deploy Edge Function KHÔNG cần supabase login". **Deploy MỘT LẦN ở cuối**, không phải mỗi phase |

Bảng `score_conversion` **cố ý để rỗng**. Đừng seed số bịa — phiên sau sẽ có người test chấm điểm và tưởng kết quả đúng.

## 6. Nguyên tắc test đã theo suốt dự án

- **Mỗi phép thử "không có X" phải kèm đối chứng "có Y".** `grep correct_answer` trên payload rỗng cũng trả 0 và trông y như đã an toàn.
- **Test cả chiều không-chặn-oan.** Guard chặn hết mọi thứ thì vô dụng ngang guard không chặn gì.
- **Test chính cái harness.** Chèn một kỳ vọng cố tình sai, nó phải FAIL và exit khác 0. Suite luôn-xanh còn tệ hơn không có suite.
- Kiểm cả **khoá** lẫn **giá trị** khi tìm bí mật — cột đổi tên vẫn bị bắt qua giá trị.

## 7. Việc tiếp theo: phase 05

Đọc [phase-05-reading-ui-and-answer-sync.md](phase-05-reading-ui-and-answer-sync.md).

Payload từ `start-attempt` đã có sẵn mọi thứ UI cần: `groups` (kèm `image_path`), `questions` (đã strip), `audioParts` (path tương đối + duration), `timing` (deadline + `serverNow` + `listeningOffsetSeconds`), `savedAnswers`.

Nhắc lại điều quan trọng nhất của phase này: **localStorage là nơi làm việc, server nhận snapshot thưa** — 120s + chuyển section + `visibilitychange` + `beforeunload` + submit. KHÔNG dùng TanStack Query ở đây. `beforeunload` không đáng tin (browser crash thì không bắn) nên nhịp 120s là lớp chính, không phải bonus.
