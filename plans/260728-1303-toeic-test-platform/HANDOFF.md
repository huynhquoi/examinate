# HANDOFF — đọc file này trước khi làm gì

Cập nhật: 2026-07-31 · Commit cuối: `b65622b`

Phase 01–06 **XONG** — **đã qua MỐC SHIP**. Tiếp theo: **phase 07** (audio Listening).
`npm run verify:all` → exit 0, **19 suite**. Nếu nó không xanh thì dừng lại sửa trước khi viết code mới.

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

**THÊM MỚI một function → `docker restart` KHÔNG đủ, phải `npm run db:stop && npm run db:start`.**
Danh sách function được nướng vào container lúc TẠO, không đọc lại khi restart. Triệu chứng là
404 ở function mới trong khi function cũ vẫn chạy; `docker logs supabase_edge_runtime_examinate`
in ra danh sách nó đang serve — kiểm ở đó trước khi nghi code.

**`supabase start` KHÔNG dựng lại container edge runtime nếu nó đang `Exited`.**
OrbStack OOM-kill container này (`Exited (137)`) và `supabase start` báo thành công, in đủ URL,
nhưng **thiếu đúng container đó**. Triệu chứng: `verify:all` fail hàng loạt với **HTTP 503** và
`name resolution failed`, trong khi 11 suite không đụng Edge Function vẫn xanh.

```bash
docker ps --format '{{.Names}}' | grep edge   # rỗng = đang chết
docker start supabase_edge_runtime_examinate
```

Kiểm trước khi nghi code: 503 ≠ lỗi logic. Đã mất một lượt chạy vì chuyện này.

Đáng chú ý: trong lần fail đó, các phép thử "KHÔNG có mảng questions" / "KHÔNG có option nào" /
"ba lỗi trả cùng thông điệp" đều **PASS** trên payload 503 rỗng. Chỉ các **đối chứng**
("payload có 3 câu") mới FAIL và kéo suite xuống. Đúng lý do §6 bắt buộc mọi phép thử
"không có X" phải kèm "có Y".

**Sau `db:reset`, Kong có thể giữ IP CŨ của container đã restart → 502 ở `/auth/v1/*`.**
Triệu chứng: `getTeacherId()` báo "Không có tài khoản GV nào — chạy npm run db:reset" **dù
`auth.users` có đủ hàng**; `curl /auth/v1/admin/users` trả 502 "invalid response from upstream".
Nguyên nhân: Kong 2.8 resolve DNS upstream MỘT LẦN lúc khởi động; `db:reset` restart container
auth, nó nhận IP mới, Kong vẫn gọi IP cũ.

```bash
docker logs --tail 5 supabase_kong_examinate | grep "connect() failed"   # thấy IP Kong đang gọi
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' supabase_auth_examinate
docker restart supabase_kong_examinate                                   # cách sửa
```

Kiểm trước khi nghi seed.sql hay code: GoTrue vẫn `healthy` và vẫn trả `/health` bên trong
container — chỉ Kong không tới được nó.

**`navigator.sendBeacon` → Blob PHẢI là `text/plain`, KHÔNG được `application/json`.**
Beacon chạy ở mode `no-cors`, mode đó chỉ cho Content-Type thuộc danh sách an toàn CORS.
`application/json` không thuộc → buộc preflight → preflight chết vì
`Access-Control-Allow-Origin: *` không hợp lệ khi credentials mode là `include`.
Hậu quả: trigger cứu bài lúc đóng tab thất bại ÂM THẦM, dấu hiệu duy nhất là một dòng đỏ
trong console mà không học sinh nào nhìn thấy. Đã sập một lần ở phase 05.
`verify:sync-answers-guards` có guard đọc source để chặn tái phát — server nhận `text/plain` chỉ là
điều kiện CẦN, client vẫn phải thực sự GỬI bằng type an toàn (phép thử phía server VẪN XANH
khi client mang bug này).

**`sync-answers` trả HTTP 200 khi attempt đã nộp, kèm `phase: 'submitted'`, và BỎ snapshot.**
Client chỉ nhìn `res.ok` sẽ hiện "Đã lưu HH:MM" trong khi bài vừa làm đã bị bỏ — mất bài âm thầm
kèm UI nói dối. `syncAnswers` PHẢI kiểm `phase` và ném `AttemptFinalizedError`; nhánh lỗi PHẢI
KHÔNG gọi `markSynced`. Có guard đọc source cho cả hai điều kiện.

**Guard đọc source phải bỏ COMMENT trước khi grep.** Comment giải thích "cố ý KHÔNG gọi X" sẽ
khớp vào phép grep tìm X và báo FAIL oan. Đã sập một lần khi viết guard trên.

**React StrictMode: đừng ghép ref "chạy một lần" với cờ `alive` huỷ ở cleanup.**
StrictMode tháo effect lần đầu → `alive = false`; lần chạy thứ hai bị ref chặn nên không bắn
request mới → request DUY NHẤT đang bay bị bỏ kết quả, màn hình treo ở "Đang tải đề…" vĩnh viễn.
React 18 không còn cảnh báo setState sau unmount nên cờ đó không cần nữa. Đã sập ở
`take-exam.tsx`; typecheck và toàn bộ unit test đều XANH trong lúc màn hình không bao giờ render —
chỉ chạy browser thật mới thấy.

**PostgREST 14.15 KHÔNG serialize được non-ASCII trong `raise exception`.**
Nó bỏ luôn JSON lỗi và trả `text/plain "Something went wrong"` + HTTP 500 — mất sạch `code`,
`message`, `hint`. Đã đo trực tiếp: cùng `errcode = 'P0002'`, message ASCII trả JSON đầy đủ,
message tiếng Việt trả "Something went wrong".

Nghĩa là **mọi `raise` trong hàm gọi được qua RPC phải ASCII THUẦN**. Tiếng Việt để ở comment
và ở tầng Edge Function (nơi sinh câu chữ cho học sinh). Đã sập ở `grade_attempt`: client không
đọc được `P0002` nên không phân biệt nổi "chưa nạp bảng điểm" với "server hỏng".

Cách nhận ra nhanh: `Server: postgrest/...` + `Content-Type: text/plain` trong response header,
và PostgREST **không có dòng access log** cho request đó.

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
npm run verify:all        # 19 suite, PHẢI exit 0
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
8. **`sync-answers` lọc `question_id` theo `exam_id` của attempt.** FK chỉ bảo đảm câu TỒN TẠI, không bảo đảm nó thuộc đề này — không lọc thì id câu lấy từ đề khác vẫn insert được và phase 06 sẽ chấm trên những dòng lạc đó. Câu lạ bị loại lẻ (`rejectedCount`), KHÔNG reject cả batch.
9. **`sync-answers` KHÔNG ghi `is_correct`.** Cột đó do hàm chấm điểm ghi (phase 06); set null mỗi lần sync là xoá kết quả cron đã chấm.
10. **`use-answer-sync` bắt cả `pagehide` ngoài `beforeunload`.** iOS Safari thường không bắn `beforeunload` (đưa trang vào bf-cache). Chặn phát thứ hai bằng cờ `beaconSent` riêng — KHÔNG bằng `isDirty()`: beacon không có tín hiệu hoàn tất nên `onUnload` không gọi `markSynced`, cờ dirty vẫn bật. Bắn hai lần vốn vô hại (idempotent), cờ chỉ để đỡ một request.
11. **`flush()` chụp map TRƯỚC khi gửi và `markSynced` nhận đúng map đã gửi.** Ghi map hiện tại vào `syncedRef` là mất những câu học sinh chọn trong lúc request đang bay — chúng sẽ không bao giờ được đẩy lại.
12. **`safeLocalStorage()` bọc try/catch quanh CHÍNH `window.localStorage`**, không chỉ quanh `getItem`/`setItem`. Accessor đó ném `SecurityError` khi cookie bị chặn bằng policy; ném trong thân render là cả cây React unmount thành trang trắng, và `src/` không có ErrorBoundary nào.
13. **`answer-options.tsx` render D cho Part 1 dù `option_d` NULL.** Part 1 có 4 đáp án nhưng importer cố ý không bắt buộc option text cho part < 3 — chỉ xét `option_d !== null` thì Part 1 hiện 3 nút cho câu 4 đáp án. Còn ngủ tới khi phase 07 dùng lại component này.
14. **`doSubmit` chống nộp hai lần bằng `useRef`, không bằng state `submitting`.** State chỉ làm nút `disabled` sau khi render lại; đồng hồ hết giờ gọi `doSubmit()` trực tiếp, bỏ qua cả nút — nên một cú bấm trùng đúng giây hết giờ cho hai lần chạy song song.
15. **`expect_error`/`want_error` trong suite SQL PHẢI nhận `expected_sqlstate`.** Bản `when others` cũ ghi PASS cho MỌI exception — đã chứng minh: assertion sai tên cột (42703) và cả SQL vô nghĩa (42601) đều PASS. Đổi tên cột ở migration sau mà quên sửa test sẽ làm ~15 bất biến im lặng ngừng kiểm trong khi suite vẫn in `✓ N/N`. Thêm assertion mới thì phải kèm mã lỗi mong đợi.
16. **`ALTER DEFAULT PRIVILEGES` đã khoá ở migration `20260731090000`.** Bảng/sequence/function MỚI không còn tự được cấp quyền cho `anon`/`authenticated`/`service_role` nữa (trước đây tự cấp `Dxtm`, trong đó `D` = TRUNCATE — nguyên nhân gốc của lỗi đã xảy ra 2 lần). Hệ quả: **bảng mới phải `grant` tường minh cho `service_role`**, bằng không Edge Function lỗi ngay. Đó là chủ đích — fail-closed thay vì âm thầm mở TRUNCATE.
17. **`ErrorBoundary` bọc toàn bộ route** (`src/components/error-boundary.tsx`). Trước đó một exception lúc render là trang trắng giữa giờ thi. Thông điệp phải nói TRƯỚC TIÊN rằng bài làm còn nguyên — đó là thứ học sinh cần biết, không phải mã lỗi.
18. **`startAttempt` validate shape payload lúc runtime** (`assertValidSession`). `as StartAttemptResult` chỉ là khẳng định, bị xoá lúc compile — server đổi field thì `.filter()` nổ trong lúc render. Giờ nó thành `MalformedPayloadError` ở tầng fetch, có đường xử lý tử tế.
19. **`attempt_deadlines(uuid)` là nguồn deadline DUY NHẤT phía SQL.** `grade_attempt` KHÔNG tự tính — công thức đã có bản TS (`attempt-state.ts`) cho đồng hồ client, thêm bản thứ ba là mở đường chấm lệch với thứ học sinh nhìn thấy. `verify:deadline-parity` ràng TS ↔ SQL; đã chứng minh guard bắt được drift.
20. **Grace 30s CHỈ ở `grade_attempt`, KHÔNG ở `attempt_deadlines`.** Deadline thật là mốc học sinh thấy trên đồng hồ, phải khớp 1:1 với bản TS. Grace là dung sai cho độ trễ mạng của snapshot cuối — không phải thêm giờ làm bài. Nhét grace vào `attempt_deadlines` là làm hai bên hết so được, VÀ tặng học sinh 30s thật.
21. **Đề Reading-only → `total_score = NULL`**, chỉ có điểm Reading. Cộng điểm sàn Listening (5) vào là nói dối; thêm nữa CHECK `total_score between 10 and 990` vỡ khi reading = 5. UI hiện điểm theo TỪNG section, đừng khoá vào `total` (khoá vào `total` thì bài đã chấm xong vẫn hiện "đang chờ chấm").
22. **`score_conversion` thiếu dòng → `grade_attempt` RAISE `P0002`, attempt ở lại `in_progress`.** Có chủ đích: nạp CSV xong thì cron tự chấm cả lớp trong 5 phút. `submit-attempt` map `P0002` → HTTP 503 `score_table_missing` và nói rõ "bài đã lưu, chưa quy đổi được điểm".
23. **`grade_expired_attempts()` bắt exception TỪNG attempt.** Một attempt lỗi không được làm sập cả lượt quét — bằng không một hàng dữ liệu xấu là cả lớp không ai được chấm.
24. **`flush()` trả `FlushResult`, không phải `boolean`, và CHỜ request đang bay.** `boolean` gộp "đang bận" với "token chết" với "mạng lỗi", nên caller buộc phải hiện cùng một thông điệp cho cả ba. `doSubmit` KHÔNG `flush()` trước nữa: `submit-attempt` tự ghi đáp án trước khi chấm.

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
  Từ phase 05 việc này THƯỜNG TRỰC: `scripts/lib/verify-harness.ts` → `harnessCountsFailures()`
  dựng một harness im lặng thứ hai và kiểm bộ đếm nhích đúng một. Ba suite của phase 05 gọi nó;
  11 suite trước tự đếm tại chỗ và để nguyên.
- **`.every()` trên mảng RỖNG trả `true`.** Hai phép thử của phase 05 từng PASS trong lần chạy mà
  function trả 404 và DB không có dòng nào. Mọi `rows.every(...)` phải kèm `rows.length > 0 &&`.
- **Suite e2e phải tự dọn, hoặc phải `db:reset` trước khi chạy.** Attempt seed dùng chung giữ
  `attempt_answers` qua các lần chạy → `savedAnswers` lớn dần và các kỳ vọng "còn 2 đáp án" vỡ
  vì trạng thái sót, không vì code sai.
- Kiểm cả **khoá** lẫn **giá trị** khi tìm bí mật — cột đổi tên vẫn bị bắt qua giá trị.
- **Verify UI bằng browser THẬT, không chỉ typecheck.** Bug treo màn hình ở phase 05 sống qua
  typecheck, lint và 13 suite. Chrome có sẵn ở `/Applications/Google Chrome.app`; dùng
  `puppeteer-core` (không tải Chromium) cài trong thư mục tạm, đừng thêm vào `package.json`.
## 7. Việc tiếp theo: phase 07 — Audio Listening

Đọc [phase-07-listening-audio-layer.md](phase-07-listening-audio-layer.md).

**Mốc ship đã qua.** Phase 06 xong nghĩa là đã có bài thi Reading-only hoàn chỉnh, chấm được
điểm, tổ chức thi thật với lớp được ngay — chỉ còn chờ 2 việc của user ở mục 5
(`score_conversion` CSV + nhập 1 đề thật).

Những gì phase 06 để lại sẵn cho phase 07:

- **Các hook lưu/sync trung tính với section** (đã kiểm, không có logic riêng Reading trong
  `use-answer-store` / `use-answer-sync` / `use-exam-timer`). `take-exam.tsx` có nhánh
  `phase === 'listening'` đang hiện thông báo tạm — **thay nhánh đó, đừng sửa hook**.
- **Trigger "chuyển section" CHƯA có implementation.** Comment đầu `use-answer-sync.ts` liệt kê
  nó trong 5 trigger, nhưng không có gì tự gọi. Phase 07 phải tự `flush()` ở biên
  Listening → Reading; nó không tự xảy ra.
- `attempt_deadlines` đã cộng `stall_credit_seconds` vào deadline Listening, và `grade_attempt`
  dùng chung hàm đó → phần bù mạng chập chờn đã thông suốt tới lúc chấm.
- **`listeningOffsetSeconds` CHƯA trừ `stall_credit_seconds`** (`attempt-state.ts`). Reload sau
  khi được bù sẽ seek VƯỢT vị trí thật, học sinh mất đoạn chưa nghe (≤180s). Đây là finding M2
  của bản review phase 01–05 — **phải sửa trước khi nối audio thật**, vì phase 07 dựa đúng vào
  con số này.
- `exam_audio_parts.duration_seconds` đã có sẵn từ phase 03 (ffprobe lúc import).

**Còn nợ từ bản review phase 01–05** (xem
[báo cáo](../reports/reviewer-260731-0837-phase-01-05-audit.md), mục "CÒN LẠI") — theo thoả
thuận, làm sau khi đi hết dự án:

- **H1** — `start-attempt` trả TOÀN BỘ đề kể cả Reading khi đang ở phase Listening. Chưa lộ vì
  mọi đề fixture đều Reading-only; **thành thật ngay khi phase 07 có audio**. Cần user quyết:
  filter theo phase (phải fetch lần 2 lúc chuyển section) hay chấp nhận hàng rào là đồng hồ.
- **H3/H4/H5** — atomicity phía Storage của importer. Nên sửa TRƯỚC khi nhập đề thật (~54 file
  media, xác suất gặp 1 file sai đuôi là cao).
- H10, H11 và toàn bộ Medium/Low.
