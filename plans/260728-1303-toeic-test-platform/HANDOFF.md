# HANDOFF — đọc file này trước khi làm gì

Cập nhật: 2026-08-04 · Commit cuối: `31e2b99`

Phase 01–09 **XONG**. Sau đó: **audio một file mỗi group** (4.50) và **trang nhập đề qua web** (4.54).
`npm run verify:all` → exit 0, **41 suite**. Nếu nó không xanh thì dừng lại sửa trước khi viết code mới.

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

**THÊM MỚI một FILE mà Edge Function import → cũng phải `db:stop && db:start`.**
Không chỉ function mới. Thêm `strip-xlsx-comments.ts` rồi `docker restart` thì worker chết với
`Module not found "file:///.../strip-xlsx-comments.ts"` dù file CÓ trên đĩa — module graph được
nướng vào container lúc TẠO. Ra HTTP 503 `Worker failed to boot`, đọc `docker logs` là thấy ngay.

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

**`coalesce` / `least` / `greatest` KHÔNG qualify được bằng `pg_catalog.`**
Chúng là cấu trúc của PARSER, không phải hàm trong catalog — `pg_catalog.coalesce(...)` làm
migration chết với `function pg_catalog.coalesce(bigint, integer) does not exist`. Với
`search_path = ''` thì cứ để TRẦN: `pg_catalog` luôn được tìm đầu tiên bất kể search_path, nên
`sum`/`make_interval`/`least` không qualify vẫn an toàn. Đã làm chết một lần bootstrap DB.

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
npm run db:reset          # migration + seed.sql
npm run seed:scores       # BẮT BUỘC SAU MỖI db:reset — xem cảnh báo ngay dưới
npm run verify:all        # 41 suite, PHẢI exit 0
npm run verify:offline    # 15 suite KHÔNG cần DB — nhanh; CI chạy đúng chuỗi này
npm run verify:all:remote # 7 suite chạy được trên remote

npm run dev               # → .env       (local)
npm run dev:remote        # → .env.remote

npm run gen:template      # sinh templates/exam-template.xlsx (không commit, *.xlsx bị gitignore)
npm run import:exam -- de.xlsx --media <dir> --title "..."
```

**`db:reset` XOÁ `score_conversion` VÀ KHÔNG NẠP LẠI.**
`seed.sql` cố ý không seed bảng đó (NEVER #9: mỗi form đề có bảng quy đổi riêng, seed số bịa vào
là mời phiên sau tin nhầm kết quả chấm). Bảng rỗng thì `submit-attempt` trả 503
`score_table_missing` và `regrade_exam_answers` BỎ QUA mọi attempt trong im lặng — cả hai đều
đúng thiết kế, nhưng trông y như code hỏng. Nguồn dữ liệu: `seed/score-conversion.csv` (gitignore,
202 dòng). Chạy `npm run seed:scores` ngay sau mỗi `db:reset`.

`db:reset` cũng xoá **đề, học sinh, lượt thi** đã nhập trên local. Không có đường hoàn tác — cân
nhắc trước khi chạy nếu đang giữ một đề nhập tay chưa đưa lên remote.

**Tài khoản GV sau `db:reset`** (chỉ local — `seed.sql` không chạy trong `db push`):

| Email | Mật khẩu | Dữ liệu của riêng nó |
|---|---|---|
| `gv@examinate.local` | `examinate-dev` | `[DEV] Đề mẫu 3 câu Part 5` · HS "Nguyễn Văn A" · token `…00ff` |
| `test@gmail.com` | `123456` | `[TEST] Đề mẫu 2 câu Part 5` · HS "Phạm Thị D" · token `…00fe` |

Mỗi tài khoản CHỈ thấy dữ liệu của mình (RLS `created_by = auth.uid()`) — đăng nhập chéo là cách
kiểm cách ly GV bằng mắt, không cần chạy test. Fixture của suite neo vào `gv@examinate.local`
(`getTeacherId`), đừng đổi email đó.

Attempt test cố định: `http://127.0.0.1:5173/t/00000000-0000-4000-8000-0000000000ff`
(đề Reading-only 3 câu Part 5)

## 4. Đã lệch khỏi CLAUDE.md — đã áp dụng, đừng "sửa lại"

1. ~~**`exam_audio_parts`** (PK `exam_id, part`) thay cho `audio_url` trên `question_groups`.~~ **ĐÃ ĐẢO NGƯỢC** — xem mục 4.50. Bảng đó đã bị bỏ; audio trở lại `question_groups` vì cấu trúc giờ là một file mỗi group.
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
25. **Phần Nghe dài theo ĐỘ DÀI BĂNG, không theo `duration_listening`** (`effectiveListeningSeconds`). TOEIC: 45 phút là độ dài băng, không phải khoảng thời gian được cấp. Neo vào con số cấu hình tạo khoảng chết — với đề băng ngắn thì màn hình kẹt vĩnh viễn ở "Đang chuyển sang phần Đọc…". `min(cấu hình, băng)` giữ 2700 làm trần cứng cho file lỗi metadata. Có ở CẢ `attempt-state.ts` và `attempt_deadlines`; `verify:deadline-parity` chặn trôi.
26. **`start-attempt` KHÔNG đóng dấu `listening_started_at`.** Đồng hồ Nghe chạy khi bấm "Bắt đầu" (`start-listening`) — cần user gesture cho autoplay policy, và cần preload Part 1 trước. Đóng dấu lúc mở link thì HS mạng yếu mất giờ oan, mà `stall_credit` không bù được vì audio chưa từng chạy. Đề Reading-only VẪN đóng dấu ngay (không cần gesture).
27. **Payload LỌC THEO PHASE** (`_shared/exam-sections.ts`, quyết định H1). Đang nghe → chỉ Part 1–4. Chưa bấm Bắt đầu → KHÔNG câu nào (đồng hồ chưa chạy nên đọc trước là đọc vô thời hạn). Hệ quả: client PHẢI fetch lại ở biên chuyển section — kiến trúc "fetch một lần" của phase 04/05 không còn đúng.
28. **Chuyển section phải HỎI LẠI tới khi server đồng ý, không gọi một lần.** Đồng hồ client về 00:00 sớm hơn deadline server vài trăm ms (lệch giờ + trễ mạng + làm tròn), nên `start-attempt` vẫn trả `listening`; cờ one-shot bật rồi thì kẹt VĨNH VIỄN. `listening-exam.tsx` hỏi lại mỗi 2s, tự dừng khi component unmount.
29. **`listeningOffsetSeconds` đã TRỪ `stall_credit_seconds`.** `đã nghe = đã trôi − đã đứng`. Không trừ thì reload sau một lần nghẽn 60s seek vượt 60 giây chưa từng nghe. Client nhận thêm `timing.stallCreditSeconds` để tự chỉnh khi credit tăng giữa phiên.
30. **`add_stall_credit` là SQL function, cap 180 trong SQL.** Read-modify-write ở Edge Function làm mất bản cập nhật khi hai báo cáo stall gối nhau (cùng đọc 40, cùng ghi 70 thay vì 100).
31. **`flush()` trả `FlushResult`, không phải `boolean`, và CHỜ request đang bay.** `boolean` gộp "đang bận" với "token chết" với "mạng lỗi", nên caller buộc phải hiện cùng một thông điệp cho cả ba. `doSubmit` KHÔNG `flush()` trước nữa: `submit-attempt` tự ghi đáp án trước khi chấm.
32. **`manualChunks` cho `@tanstack/react-query` đã bị XOÁ khỏi `vite.config.ts` — ĐỪNG THÊM LẠI.** Nó làm đúng ngược lại mục đích: manifest ghi `index.html → static: ['_teacher-vendor-*.js']`, tức chunk entry mà MỌI route tải (kể cả `/t/:token`) import TĨNH cái chunk 43 kB chỉ gồm TanStack. Tách thủ công một thư viện ra chunk riêng thì Rollup phải neo chunk đó vào đâu đó, và nó neo vào entry — `React.lazy` không cứu được nữa. Bỏ đi thì Rollup tự đặt TanStack vào chunk `teacher-app`, chỉ đến được qua import ĐỘNG; chunk trang thi 271 kB → 235 kB. **`React.lazy` MỘT MÌNH là đủ.** `verify:student-bundle` chốt lại (đã chứng minh nó FAIL khi bật `manualChunks` trở lại). Ghi chú M15 trong HANDOFF §7 cũ nói ngược điều này — đó là suy đoán, dòng này là số đo.
33. **`status` trong DB KHÔNG tự đổi thành `expired`.** Không ai chạy `UPDATE` cho việc đó, và `grade_expired_attempts` chỉ chấm bài quá hạn ĐÃ bắt đầu. Nên "hết hạn" phải SUY RA lúc hiển thị (`attempt-display-status.ts`): `pending` + quá `expires_at` = em này không kịp mở link. Đọc thẳng `status` thì bảng theo dõi hiện "Chưa mở link" và GV ngồi chờ một em không bao giờ vào được nữa.
34. **Bài đã nộp KHÔNG xoá được — trigger `protect_submitted_attempt`, không phải policy RLS.** `service_role` bypass RLS nên policy chỉ chặn đúng đường đi ít nguy hiểm nhất; trigger áp cho MỌI role. `attempt_answers` cascade theo `exam_attempts`, nên một `.delete()` gọi tay là mất cả điểm lẫn toàn bộ đáp án đã sync. **Hệ quả cho fixture:** muốn xoá attempt đã nộp thì phải hạ `status` trước (`cleanupAttempt` đã làm) — bằng không `.delete()` của supabase-js thất bại ÂM THẦM (nó không throw) và để lại rác, kể cả trên remote.
35. **Client KHÔNG sinh `token`.** `useCreateAttempts` để trống `token` và `status`, cả hai là DEFAULT của DB (`gen_random_uuid()` / `'pending'`). `crypto.randomUUID()` phía trình duyệt phụ thuộc môi trường ta không kiểm soát, và một client bị sửa có thể chọn token trùng ý muốn.
36. **`MediaUploadError` mang theo `uploadedPaths` — đừng đổi lại thành Error trơn.** Upload media tuần tự và dừng ở file lỗi đầu tiên; danh sách file ĐÃ lên nằm trong biến local của `uploadMedia`. Ném Error trơn là caller không có gì để dọn, và đề thật ~54 file thì hỏng ở file thứ 40 để lại 39 file rác VĨNH VIỄN trong bucket private — lúc đó chưa có hàng `exams` nào để truy vết chúng về đâu. `try` phải bọc CẢ vòng lặp, không chỉ lời gọi `upload`: `readFileSync` cũng ném và nó ném Error trơn.
37. **`deleteUploaded` trả `CleanupResult`, KHÔNG nuốt lỗi.** `remove()` chỉ trả về object nó THỰC SỰ xoá — path không có trong đó là path chưa dọn. Bản trước bỏ `error` rồi CLI in "✓ đã dọn" vô điều kiện: báo sai theo đúng hướng nguy hiểm nhất, vì GV tin là đã sạch và không đi kiểm bucket.
38. **Allow-list đuôi media (`ALLOWED_MEDIA_EXTS`) là MỘT nguồn, validator và upload cùng dùng.** Kiểm đuôi chỉ lúc upload là trái nguyên tắc của chính pipeline ("validate TRƯỚC upload"): `.wav` tồn tại trên đĩa đi qua hết validator rồi chết giữa lúc upload, sau khi đã có file lên bucket.
39. **`attempt_answers.question_id` là `on delete RESTRICT`** (không phải cascade). Xoá một câu hỏi không được xoá đáp án của attempt ĐÃ CHẤM — dự án dùng `restrict` ở tầng exam vì đúng lý do đó, tầng question phải giống. `attempt_id` vẫn CASCADE, nên thứ tự dọn là **attempt trước, đề sau** (`cleanupAttempt` → `cleanupExam`). Đảo thứ tự là gặp 23503.
40. **`import_exam` tự đếm lại số row đã ghi.** `jsonb_array_elements` trên giá trị không-phải-array bỏ qua trong IM LẶNG, nên payload thiếu key `questions` từng tạo ra một hàng `exams` "trông như thật" với 0 câu. Và `group_key` trùng thì RAISE, không `jsonb_set` ghi đè — ghi đè là gắn câu sang group khác mà không lỗi gì.
41. **Bảng `score_conversion` bị chặn nếu TUYẾN TÍNH.** `validate-score-conversion.ts` từ chối bảng mà ≥90/99 dòng giữa đúng bằng `raw × 5` — đó là NEVER #9 dưới dạng dữ liệu, và là đúng thứ người ta điền khi không tìm được bảng gốc. Kèm neo hai đầu (raw 0→5, raw 100→495) để bắt bảng lệch đều, và bước nhảy ≤ 25 để bắt thiếu dòng.
42. **CSP chèn lúc BUILD, đọc origin từ `VITE_SUPABASE_URL`** (`cspPlugin` trong `vite.config.ts`), không phải header ở `vercel.json`. Dev server cần WebSocket cho HMR nên CSP chỉ áp ở `apply: 'build'`. Đổi CSP thì PHẢI kiểm trên bản build (`npm run preview`) — dev server không có meta tag đó, nên hỏng CSP là loại lỗi chỉ lộ ở production.
43. **Suite dọn fixture theo NGĂN XẾP trong `finally`**, đăng ký ngay sau mỗi lần tạo. Dọn tuần tự ở cuối file nghĩa là setup ném giữa đường sẽ bỏ lại nguyên đống — tệ nhất là một hàng `score_conversion`, vì một dòng lạc làm phiên sau test chấm điểm ra số sai mà tin là đúng.
44. **`get-result` là LỐI RA DUY NHẤT của `correct_answer`.** Ba điều kiện, thiếu một là vi phạm NEVER #1 hoặc §8: token hợp lệ → đã nộp → `review_unlocked_at` KHÁC NULL. Điều kiện thứ ba KHÔNG suy ra được từ thứ hai (`status = 'submitted'` một mình nghĩa là em nộp sớm có đáp án khi lớp còn đang thi). Rẽ nhánh Ở SERVER — trả hết rồi để React ẩn là không ẩn gì. Nhánh KHOÁ đi qua `assertNoSecretsInPayload`, nhánh MỞ thì KHÔNG (nó cố ý chứa bí mật); sự bất đối xứng đó là chỗ dễ sai nhất và `verify:get-result` kiểm đúng nó. Đã chứng minh: bỏ điều kiện thứ ba → 8 phép thử FAIL.
45. **`exam_question_stats` là hàm ĐẦU TIÊN và DUY NHẤT `authenticated` được EXECUTE.** Bất biến trong `schema-invariants.sql` giờ là ALLOW-LIST, không còn là "không hàm nào" — thêm hàm mới cho `authenticated` là phải sửa dòng đó, thấy trong diff. Hàm kiểm `exams.created_by = auth.uid()` NGAY DÒNG ĐẦU (SECURITY DEFINER không có ownership check là mọi tài khoản đọc được mọi đề), và output chỉ có `question_no`/`part` + ba con số. `auth.uid()` là NULL khi gọi bằng service_role, nên Edge Function cũng không lách qua — đúng chủ đích.
46. **Thống kê chỉ đếm attempt `submitted`.** Attempt đang thi có `is_correct` NULL vì chưa chấm; gộp vào là biến "chưa chấm" thành "sai" và bảng thống kê nói dối GIỮA buổi thi.
47. **`Blob.text()` BỎ BOM theo spec.** Kiểm "CSV có BOM" bằng `.text()` sẽ luôn FAIL dù BOM có thật trong bytes. Phải đọc `arrayBuffer()` và so 3 byte đầu `EF BB BF`. Cũng đừng dán ký tự U+FEFF thật vào source — nó vô hình, `no-irregular-whitespace` báo lỗi, và người đọc diff không thấy nó ở đâu; viết `'\uFEFF'`.
48. **`AttemptRow` sống ở `attempt-row.ts` (chỉ type, không import gì).** `export-results-csv.ts` là hàm thuần có suite chạy bằng `tsx` từ Node, mà `use-attempts.ts` import `@/lib/supabase-client` — alias `@` không có trong tsconfig của `scripts/`, và module đó ném lỗi lúc import nếu thiếu biến môi trường Vite. Cùng lý do, `safeLocalStorage` phải ở file React (`use-answer-store.ts`) chứ KHÔNG ở `answer-storage.ts`: file đó compile bằng tsconfig Node, không có lib DOM.
49. **KHÔNG có trang "chi tiết bài của một HS" cho GV.** Đường đó đã tồn tại: GV mở chính link của em đó sau khi mở review. Thêm một trang GV riêng là thêm một đường thứ hai cho `correct_answer` đi ra — đúng cái §8 muốn thu về một cửa.
50. **AUDIO LÀ MỘT FILE MỖI GROUP LISTENING — không phải 4 file theo part.** 54 file cho đề đầy đủ (Part 1: 6, Part 2: 25, Part 3: 13, Part 4: 10). Migration `20260731160000` đảo ngược `20260728120300`: `audio_url` + `audio_duration_seconds` trở lại `question_groups`, bảng `exam_audio_parts` bị DROP. Tiền đề cũ ("54 group trỏ vào 4 file → lặp → không nhất quán") không còn đúng: mỗi group một file riêng, `checkAudioConsistentPerPart` đổi thành `checkAudioUniquePerGroup` (bất biến NGƯỢC lại — hai group dùng chung một file mới là lỗi).
    · **Vì sao đổi:** với băng liền 45 phút, app chỉ có một con số offset nên KHÔNG biết khi nào chuyển câu → phải hiện cả 100 câu và để học sinh tự dò. Một file mỗi group thì biên nằm trong dữ liệu; UI hiện đúng nhóm câu đang được đọc.
    · **Khoảng nghỉ nằm TRONG file** GV cắt. Không có hằng số "nghỉ N giây" ở đâu — timeline là phép nối thuần.
    · **Toán deadline KHÔNG đổi.** `effectiveListeningSeconds = min(duration_listening, tổng băng)` giữ nguyên; chỉ NGUỒN của tổng đổi sang `sum(question_groups.audio_duration_seconds)`. `attempt-state.ts` không sửa một dòng.
51. **`audioSegments` là mảng RIÊNG trong payload, không nằm trong `groups`.** Ở `not_started`, `filterToParts` bỏ HẾT group (chưa được xem câu nào) — nếu audio nằm trên group thì màn hình Bắt đầu không còn gì để preload. Đã sập một lần đúng như vậy. Mảng này dẫn xuất từ `examData.groups` ngay trong `session-payload.ts` mỗi lời gọi, nên không phải hai nguồn sự thật.
52. **Sửa `_shared/*` thì PHẢI `docker restart supabase_edge_runtime_examinate`, và lỗi import hiện ra dạng HTTP 503 + `InvalidWorkerCreation`** trong `docker logs`, KHÔNG phải 500. Đổi tên một export (`signImageUrls` → `signMediaPaths`) mà quên một caller làm mọi function dùng file đó chết cùng lúc — 25 phép thử FAIL với 503, trông y như edge runtime bị OOM. Đọc log trước khi nghi container.
53. **Sinh lại thân hàm plpgsql bằng phép THAY THẾ VĂN BẢN từ migration gốc, đừng chép tay.** `grade_attempt` dài 130 dòng với bốn nhánh clamp; bản chép tay của tôi lệch mất mấy điều kiện và chỉ phát hiện được vì đối chiếu lại với file gốc. Script đọc file cũ, `assert old in s`, replace, ghi ra migration mới — mọi thứ ngoài chỗ định sửa là byte-identical.
54. **Trang nhập đề `/teacher/exams/new` — Excel parse Ở SERVER, không ở browser.** `import_exam` chỉ cấp EXECUTE cho `service_role` và `questions`/`question_groups` deny-all với `authenticated`, nên đường nào cũng phải qua Edge Function `import-exam`. Parse ở đó thì dùng ĐÚNG `parse-workbook.ts` + `validate-exam.ts` mà CLI dùng — 26 case test đang bảo vệ chúng; parse ở browser là bản thứ hai của cùng luật và bản trôi đi sẽ là bản không ai test. Ba action: `read` (multipart, trả rows + lỗi + summary), `upload` (cấp signed upload URL), `import` (validate lại rồi ghi).
55. **`import-exam` là function DUY NHẤT yêu cầu JWT** — nó không có entry trong `config.toml` nên giữ mặc định `verify_jwt = true`. Sáu function kia là của học sinh (`verify_jwt = false`, token UUID trong body). `created_by` đọc từ JWT qua `auth.getUser()`, KHÔNG từ body.
56. **Mọi `mediaPaths` phải nằm dưới `examId` mà `action=upload` vừa sinh** — và `examId` do SERVER sinh, không nhận từ client. Không kiểm thì client sửa path trỏ sang thư mục đề của GV khác, và signed URL lúc thi (do server sinh theo đường dẫn trong DB) sẽ phát audio của người ta trong đề này.
57. **`import type X from 'bare-specifier'` KHÔNG an toàn cho file mà Edge Function import.** Deno resolve CẢ type import khi dựng module graph: `import type ExcelJS from 'exceljs'` làm worker chết lúc boot với `Failed resolving types` → HTTP **503**, không phải lỗi compile. `parse-workbook.ts` giờ khai kiểu theo CẤU TRÚC (`WorkbookLike`), nên CLI truyền `exceljs` và Edge Function truyền `npm:exceljs@4` mà không ai phải resolve gì. Cùng lý do, `build-template-workbook.ts` NHẬN `ExcelJS` làm tham số.
58. **Media upload đi TRỰC TIẾP browser → Storage bằng signed upload URL.** 61 file / ~21 MB qua một Edge Function là đường sai (giới hạn body). `authenticated` vẫn KHÔNG có policy nào trên bucket — quyền nằm trong token, dùng một lần, một path.
59. **Sau khi ghi xong PHẢI `invalidateQueries(['teacher','exams'])` TRƯỚC khi điều hướng.** `useExams` có `staleTime: 30_000`; không invalidate thì GV nhập đề xong, quay về trang Đề thi và KHÔNG THẤY đề mình vừa nhập trong 30 giây — rồi bấm nhập lại. Đã quan sát trực tiếp trên browser.
60. **Dọn `score_conversion` trong test = TRẢ LẠI NGUYÊN TRẠNG, không phải xoá sạch.** Từ 2026-08-01 bảng mang SỐ THẬT, nên `cleanupScoreConversion` cũ (xoá trắng) nuốt mất bảng sau đúng một lần `verify:all` — triệu chứng chỉ hiện ở lần nộp bài kế tiếp dưới dạng `P0002 score_conversion missing`, cách nguyên nhân hàng giờ. Giờ: `snapshotScoreConversion()` gọi TRƯỚC `try`, `cleanupScoreConversion(admin, snapshot)` trong `finally`. Tham số snapshot **bắt buộc, không có mặc định** — để TypeScript ép mọi call site phải nghĩ, thay vì một chỗ quên truyền là lặng lẽ mất dữ liệu.
61. **Ba khối test "chưa nạp score_conversion" từng ăn theo việc bảng LUÔN RỖNG.** `verify-grade-attempt` (nằm sau `finally`), `verify-grade-cron` và `verify-submit-attempt` (nằm trước `seed`) đều không tự làm rỗng bảng — chúng chỉ đứng đúng chỗ. Khi bảng có số thật, cả ba **xanh giả hoặc đỏ oan**. Giờ mỗi khối tự `delete` rồi tự khôi phục: nói ra ý định thay vì dựa vào trùng hợp về thứ tự. Và `verify-rls` chỉ dựng dòng `reading/100` tạm khi bảng CHƯA có nó — trước đây nó insert vô điều kiện rồi xoá vô điều kiện, tức là xoá mất một dòng thật.
62. **Trang `/teacher/scores` đi qua Edge Function, KHÔNG qua RLS policy.** Migration RLS ghi thẳng: "đừng thêm policy nào cho 4 bảng trên — thứ cần là một Edge Function". Và `authenticated` không được `grant` gì trên `score_conversion` nên policy cũng vô dụng. Function `score-conversion` yêu cầu JWT (không có entry `config.toml`), là function thứ HAI như vậy sau `import-exam`.
63. **Lưu bảng là CHẤM LẠI, trong cùng một lời gọi.** `save` chạy `remap_scaled_scores()` ngay sau khi ghi. Bảng đổi mà điểm cũ ở lại là hai nguồn sự thật mâu thuẫn, và vài tuần sau không ai biết bên nào đúng. Hàm chỉ ánh xạ lại raw → scaled cho attempt đã `submitted` — KHÔNG đếm lại câu đúng, KHÔNG clamp lại: bài làm không đổi, chỉ phép quy đổi đổi. (Gọi lại `grade_attempt` còn không làm gì cả — nó `return` sớm với attempt đã nộp.)
64. **`validate-score-conversion.ts` chuyển từ `scripts/lib/` sang `src/lib/`.** `tsconfig.app.json` chỉ `include: ["src"]` nên browser không import được từ `scripts/`. Đặt ở `src/lib/` thì CẢ BA chỗ dùng chung một bộ luật: importer CSV, Edge Function, và ô nhập trên trang GV (báo lỗi ngay lúc gõ). Cùng lý do `toeic-constants.ts` đã nằm ở đó.
65. **ExcelJS ĐỌC KHÔNG ĐƯỢC comment do editor khác ghi → phải gỡ comment trước khi load.** Nó tra `options.comments[rel.Target]`; ExcelJS tự ghi `../comments1.xml` (tra được) còn editor khác ghi `/xl/comments/comment1.xml` (tuyệt đối → MISS → `TypeError: ... reading 'comments'`). Crash trong `reconcile`, `ignoreNodes` KHÔNG cứu được. File mẫu của dự án CÓ ghi chú hover nên mọi đề soạn từ nó rồi lưu bằng editor khác đều rơi vào đây — một đề 200 câu hoàn chỉnh bị từ chối kèm câu chẩn đoán SAI ("Phải là .xlsx thật"). `stripXlsxComments` nhận `JSZip` làm THAM SỐ, cùng lý do `build-template-workbook.ts` nhận `ExcelJS` (bài học 57). `verify:xlsx-comment-strip` có đối chứng: cùng bytes đó, không gỡ thì ExcelJS ném lỗi thật.
66. **Part 1 và Part 2 ĐƯỢC PHÉP để trống `opt_a..opt_d` và `question_text`.** Đúng §3: nội dung nằm trong audio, trên giấy Part 1 chỉ có ảnh và Part 2 chỉ có dòng "Mark your answer...". CHECK `questions_answer_points_to_real_option` miễn trừ bằng `part < 3`, và validator không có luật nào đòi option text. Cột `answer` thì VẪN phải có — đó là thứ dùng để chấm.
67. **ẢNH ĐƯỢC PHÉP Ở MỌI PART; chỉ AUDIO bị giới hạn Part 1–4.** Từng có luật "part không bắt buộc ảnh thì cấm có ảnh", và nó SAI với TOEIC thật: Part 3/4 mấy câu cuối có graphic ("Look at the graphic"), Part 6/7 mà layout email/form/bảng biểu mang nghĩa thì crop ảnh là cách nhập ĐÚNG (§5 — OCR ra text là mất nghĩa). Luật đó từ chối một đề 200 câu hợp lệ. DB chưa bao giờ chặn: chỉ có `question_groups_audio_listening_only`, không có ràng buộc nào cho `image_url`. Đánh đổi đã biết: mất khả năng bắt `image_file` gõ lạc dòng — chấp nhận, vì ảnh lạc chỉ tốn một file trên bucket còn từ chối đề đúng thì GV không nhập được. **Audio giữ nguyên hai chiều** vì vị trí audio quyết định timeline (§6), không chỉ hiển thị. `needsImage` giờ CHỈ có nghĩa "bắt buộc" (đúng Part 1).
68. **Part 6 nhận ẢNH thay passage, y như Part 7.** Trước đây Part 6 đòi riêng passage. Đoạn văn không lấy được thành text thì crop ảnh — cần MỘT trong hai, không cần cả hai. `verify:exam-validator` có 4 case đối chứng M9a–M9d chặn ai đó thêm lại luật cấm ảnh, và `verify:listening-payload` chốt rằng group LISTENING mang `image_path` tới học sinh (cho phép nhập mà payload không mang thì ảnh không bao giờ hiện, và không có gì báo).
69. **Tìm biên đoạn audio bằng ĐẾM, không bằng nhận dạng nội dung.** Băng Listening có đúng 100 khoảng nghỉ trả lời — một cho mỗi câu. Biên giữa hai đoạn là khoảng nghỉ SAU CÂU CUỐI của group, suy từ `PART_SPEC` (`lastQuestionOfEachGroup`): Part 1/2 là mọi khoảng nghỉ, Part 3/4 là sau câu 34, 37, 40… Máy KHÔNG cần biết đang nói gì. Dò ra khác 100 → tự nhận `guessed` và nói ra là phỏng đoán, thay vì giả vờ chắc chắn. Ngưỡng dò là 3s (khoảng nghỉ 5–8s, ngắt hơi < 1s); 0.8s dò ra hàng trăm khoảng và làm phép đếm vô dụng.
70. **Cắt MP3 trên browser bằng cách LÁT FRAME, không encode lại.** Browser không có encoder MP3 (`MediaRecorder` chỉ ra webm/opus). MP3 là chuỗi frame tự mang header nên lát đúng biên frame cho ra MP3 hợp lệ, bytes y nguyên: không mất chất lượng, không thư viện, nhanh. Sai số một frame ≈ 26ms — không đáng kể so với khoảng nghỉ 5–8s. Giải mã chỉ để DÒ, ở 8kHz mono (băng 45 phút ở 44.1kHz stereo float32 chiếm ~950 MB RAM; 8kHz mono còn ~86 MB), và file cắt ra KHÔNG đi qua đường giải mã đó.
71. **BUG: frame Xing phải BỎ khỏi danh sách frame.** LAME ghi một frame giả ở đầu file chứa TỔNG SỐ FRAME của cả băng. Nó trông y như frame audio, và nếu lọt vào đoạn cắt đầu tiên thì trình phát đọc số đó rồi báo độ dài CẢ BĂNG — đoạn 1 vào DB với `audio_duration_seconds` = 45 phút và timeline vỡ ngay từ câu đầu. `verify:browser-audio-cut` bắt được bằng cách ffprobe lại từng đoạn: phép tính nói 8s, ffprobe nói 940s. Chỉ quét ~40 byte đầu payload tìm `Xing`/`Info`/`VBRI` — quét cả frame thì audio ngẫu nhiên cũng trùng chuỗi.
72. **Chọn media là GỘP, không thay thế — và phải có nút "Bỏ hết".** Picker thư mục trước đây thay thế cả danh sách, hợp lý khi nó là đường duy nhất. Từ khi có panel cắt băng thì không: nhận 54 file audio rồi chọn thêm thư mục ảnh là mất sạch 54 file, triệu chứng chỉ là "Thiếu 54 file" không rõ vì sao. Đã quan sát trực tiếp trên browser. Không hành động nào được âm thầm phá việc đã làm.
73. **`tsconfig.node.json` phải khai `paths` cho `@/*`.** Suite `verify:browser-audio-cut` import trực tiếp module phía browser, kéo chúng vào project node — mà project đó không có alias. Triệu chứng lệch nhau: `tsx` chạy được nhưng `npm run typecheck` fail, nên lỗi chỉ hiện lúc build.
74. **Marker trong `verify:student-bundle` phải là chuỗi browser THẬT SỰ gọi.** Marker đầu tiên tôi chọn cho code cắt băng (`parseTimecode`) chỉ CLI dùng nên đã bị tree-shake — phép thử "bundle sạch" XANH mà chẳng kiểm gì. Đối chứng "marker CÓ trong build" bắt được đúng chuyện đó. Mọi phép thử "không có X" phải kèm "X có ở đâu đó" (§6).
75. **Băng ETS thật KHÔNG cho ra 100 khoảng lặng — hai chuyện phải xử lý trước khi đếm.** Đo trên `Test_01.mp3` (45:53, 128kbps): dò thô ra **106**. (a) Băng xướng số câu GIỮA khoảng nghỉ (`nghỉ 5s → "Number 2." 1.6s → nghỉ 5s`), chẻ một khoảng nghỉ thành hai — `mergeSplitSilences` gộp lại khi mẩu nói < 2.5s, an toàn vì câu ngắn nhất (Part 3/4 đọc câu hỏi) cũng mất ~4s; gộp ở 2s/2.5s/3s đều ra CÙNG 101, dấu hiệu ngưỡng đặt đúng chỗ. (b) Directions đầu băng có khoảng nghỉ VÍ DỤ riêng → 101 = 100 + 1. `solveStartSeconds` GIẢI mốc đầu theo ràng buộc "sau mốc còn đúng 100", không phải đoán: thử 0 rồi cuối từng khoảng lặng đầu băng.
76. **MỐC ĐẾM và MỐC BẮT ĐẦU FILE 1 là HAI thứ — trộn chúng là làm mất phần đọc yêu cầu.** `countFromSeconds` bỏ khoảng nghỉ ví dụ ra khỏi phép ĐẾM (điều kiện để ra 100), KHÔNG cắt audio nào. `startSeconds` là chỗ file 1 bắt đầu, **mặc định 0** — directions là một phần của băng, học sinh phải nghe được, y như directions Part 2/3/4 vẫn nằm trong file đầu của part đó (4.77). Bản đầu lấy luôn mốc đếm làm mốc file 1 nên cắt mất 1:05.7 đầu băng. Ô "File đầu bắt đầu từ" (và `--start` ở CLI) chỉ dùng khi GV CHỦ ĐỘNG muốn bỏ phần đó. Cắt lại chỉ tính lại biên + lát, KHÔNG giải mã lại (giải mã băng 45 phút mất cả chục giây).
77. **Directions của Part 2/3/4 nằm trong file ĐẦU của part đó — cố ý.** Đoạn `p2-q7` dài 47s còn các câu Part 2 khác 20s, vì nó ôm cả directions Part 2. Đúng §6: băng chạy liền mạch, học sinh nghe directions trước khi part bắt đầu, y như thi thật.
78. **`is_published` từng CHỈ ĐƯỢC ĐỌC ở client — GV không có cách nào mở đề.** Đề nhập vào luôn `false` (DEFAULT của DB), và cả ba function của học sinh (`start-attempt`, `sync-answers`, `submit-attempt`) từ chối token của đề chưa mở. Nên GV nhập đề, sinh link, rồi bế tắc — phải vào Studio sửa tay. Trang theo dõi CÓ cảnh báo "link sẽ không mở được" nhưng không có lối ra; cảnh báo không kèm lối ra là bug, không phải cảnh báo. `PublishToggle` giờ có ở cả danh sách đề và trang theo dõi. Không cần Edge Function: RLS phase 02 cho `authenticated` update `exams` của mình.
79. **Mở đề thì bấm là xong, RÚT đề phải xác nhận.** Rút giữa giờ đẩy CẢ LỚP ra ngoài ngay, kể cả em đang làm dở, và phần chưa sync sẽ mất — hộp xác nhận hiện luôn số em đang `in_progress`. Rút KHÔNG xoá dữ liệu: đáp án đã sync vẫn còn (có phép thử).
80. **Fixture `buildExam` tạo đề ĐÃ MỞ — đừng tin nó khi test cờ `is_published`.** Nó cố ý vậy để mọi luồng học sinh chạy được. Bất biến thật nằm ở DB (`not null default false`), nên phép thử phải insert một đề KHÔNG khai cột đó rồi đọc lại. Bản đầu của `verify:publish-toggle` tin fixture và FAIL oan hai lần.
81. **BUG PRODUCTION: một file media thiếu trong bucket làm SẬP CẢ ĐỀ.** `createSignedUrls` KHÔNG ném khi path không tồn tại — nó trả hàng đó với `signedUrl: null`. Bản đầu đưa thẳng vào `toRelativePath`, `new URL(null)` ném, nhánh catch gọi `null.startsWith` → `start-attempt` HTTP **500 `server_error`**. Nghĩa là một lần upload lỗi trong 65 file là học sinh không mở được đề, và chỉ thấy "server_error" — không nói file nào. Giờ bỏ qua path thiếu + `console.error` đủ tên file để GV sửa; các chỗ dùng map đều đã chịu được thiếu (`?? null` / `?? ''`). `verify:listening-payload` có guard: trỏ audio sang path không tồn tại → VẪN 200.
82. **`dev-skip-listening` — lối tắt bỏ qua phần Nghe khi test, BA lớp chốt.** (1) `SUPABASE_URL` phải là local — lớp CỨNG, không phụ thuộc env nào nên không ai cấu hình sai được; trên hosted trả 404 như function không tồn tại. (2) secret `DEV_SHORTCUTS=true` trong `[edge_runtime.secrets]` của `config.toml` — khối đó CHỈ local, `functions deploy` không đẩy lên. (3) nút chỉ render khi `import.meta.env.DEV` + `VITE_DEV_SHORTCUTS`. Lớp 3 mỏng nhất và dễ vô tình phá; lớp 1 là lớp thật sự giữ. `isLocalInstance` ở FILE RIÊNG để suite Node import được mà không kéo `Deno.serve` theo.
83. **Lối tắt phải dời mốc CHÍNH XÁC, không dời cho xa.** `attempt-state` đóng dấu `reading_started_at` bằng chính hạn Nghe, nên dời `listening_started_at` về quá khứ 45 phút là phần Đọc HẾT GIỜ luôn và nhảy vào `time_up` — lối tắt trông y như một bug. Dời sao cho hạn Nghe rơi vào *ngay bây giờ* (trừ 2 giây). Phép thử chốt: sau khi bỏ qua còn > 4400s phần Đọc.
84. **`buildAttempt` dựng attempt ĐÃ Ở PHẦN ĐỌC.** Nó sinh cho các test phần Đọc nên `reading_started_at` có sẵn. Test nhánh Listening phải tự `reading_started_at: null` — bản đầu của `verify:dev-skip-listening` quên, và bốn phép thử nhận `undefined` vì lệnh bỏ qua trả "đã ở phần Đọc".
85. **Màn hình thi: CHIA ĐÔI khi có ảnh/passage, MỘT CỘT khi không.** `QuestionGroup` đã có `lg:grid-cols-2` từ trước, nhưng trang Reading bị thanh danh sách câu 260px ăn mất chỗ nên hai cột bị bóp. Đã bỏ thanh đó (số câu đã làm vẫn thấy ở header), cả hai trang dùng `max-w-[90vw]`. Group KHÔNG có context thì tự bó `max-w-3xl`: câu Part 2 là "Mark your answer", câu Part 5 là một dòng — kéo hết 1440px thì mắt phải quét ngang cả màn hình cho một dòng chữ. Dưới `lg` xếp dọc lại: chia đôi trên điện thoại là hai cột không đọc được gì.
86. **Cột passage phải DÍNH và tự cuộn (`lg:sticky lg:top-20` + `max-h` + `overflow-y-auto`).** Part 7 double/triple passage dài hơn màn hình; nếu passage cuộn theo trang thì đọc tới câu 3 là đoạn văn đã trôi mất — đúng cái mà chia đôi định giải quyết. `top-20` khớp header dính (~72px).
87. **Ảnh Part 1 hỏng thì `PassagePanel` KHÔNG render `<img>`** — nó hiện "Không tải được hình". Đúng thiết kế, nhưng nó làm phép thử layout tưởng là chia đôi hỏng: fixture của tôi dùng PNG bịa bằng hex nên vào đúng nhánh lỗi đó. Fixture ảnh phải sinh bằng ffmpeg, không bịa byte.
88. **KHÔNG bỏ qua đoạn audio được ở phía client — cơ chế chống tua chặn.** `use-sequential-audio` có watchdog so `el.currentTime` với `positionAt(offsetAt())` rồi KÉO VỀ nếu lệch; và hết một đoạn thì đoạn kế tiếp tính từ OFFSET SERVER, không phải "đoạn hiện tại + 1". `currentGroupId` (quyết định hiện câu nào) cũng suy từ offset server. Nên "tắt audio rồi phát cái sau" bị kéo về ngay và câu hiển thị không đổi — đúng thiết kế, đó là thứ chặn học sinh tua. Lối tắt phải dời `listening_started_at` phía server, rồi client tự đi theo.
89. **Bỏ qua một đoạn → PHẢI tải lại trang.** `offsetAt()` tính từ mốc server CHỤP LÚC MỞ TRANG, nên dời mốc trong DB xong client vẫn dùng số cũ. `onSectionEnd` không dùng được (nó chuyển sang phần Đọc). Tải lại là đường resume thật (§6) nên lối tắt còn kiểm luôn đường đó.
90. **`computeSkipTargetOffset` quy cả hai chế độ về OFFSET ĐÍCH.** `offset = clamp(elapsed − stall, 0, trần)`, nên đổi sang mốc chỉ còn MỘT phép: `listening_started_at = now − target − stall`. `all` → trần + 2; `segment` → offset + phần còn lại của đoạn + 1 (cộng 1 vì `positionAt` dùng `<`, rơi đúng biên thì một giây trôi giữa lúc tính và lúc ghi là lệch về đoạn cũ). Dùng CHUNG `positionAt`/`inPlayOrder` với client — hai bản của cùng phép cộng dồn là mở đường cho lối tắt nhảy sang đoạn khác với đoạn màn hình đang hiện.
91. **BUG: `verify:score-conversion-page` từng ghi điểm GIẢ lên bài thật.** `action=save` chạy `remap_scaled_scores()`, và hàm đó ánh xạ lại điểm MỌI attempt đã nộp trong DB — kể cả bài thật không liên quan tới test. Suite bản đầu chỉ trả lại BẢNG trong `finally`, không chấm lại, nên bài thật giữ điểm theo bảng giả (`fakeScaled + 3` từ `validTable(3)`). Đã xảy ra: một bài 24 câu nghe / 7 câu đọc hiện **85/23** thay vì **130/30**, và không gì báo vì điểm vẫn trong dải hợp lệ. Dấu hiệu nhận ra: **23 không thể là điểm Reading** — mọi giá trị trong bảng đó là bội của 5. Giờ `finally` gọi `remap_scaled_scores()` sau khi trả bảng, và có phép thử vân tay chạy SAU `finally` chốt "điểm mọi bài đã nộp Y NGUYÊN".
92. **Test gây tác dụng phụ TOÀN CỤC phải hoàn tác TÁC DỤNG PHỤ, không chỉ hoàn tác đầu vào.** Trả `score_conversion` về nguyên trạng là hoàn tác đầu vào; điểm đã bị ghi đè thì vẫn sai. Mọi suite gọi một RPC quét cả bảng cần tự hỏi: nó đã đụng vào hàng nào ngoài fixture của mình?
93. **Trang xem lại: danh sách câu BÊN TRÁI, tô màu theo đúng/sai, bấm là cuộn tới.** Lọc theo part khiến câu ở part khác KHÔNG có trong DOM, nên `jumpTo` phải đổi part rồi cuộn Ở LẦN RENDER SAU (state `pending` + `useEffect`) — cuộn ngay trong handler thì ref chưa có phần tử và không gì xảy ra, im lặng. Phân loại dùng CHUNG `reviewStatus` với thẻ câu; màu thì hai bảng riêng (badge vs ô 32px cần tương phản khác). Nhãn chữ trong `title`/`aria-label` + chú giải: 8% nam giới mù màu đỏ-lục.
94. **BUG: F5 giữa phần Nghe làm audio chết, không có đường hồi phục.** Comment cũ trong `listening-exam.tsx` lập luận: "`start-listening` vừa được bấm nên document có user gesture → `play()` hợp lệ". ĐÚNG ở lần vào đầu, SAI sau khi tải lại: gesture nằm ở document TRƯỚC, document mới không có gesture nào nên `play()` bị autoplay policy từ chối. Bản đầu chỉ `setAudioError(true)` rồi dừng → học sinh mắc kẹt với thông báo lỗi trong lúc đồng hồ vẫn chạy. Giờ: bắt cú tương tác kế tiếp ở BẤT KỲ đâu (`pointerdown`/`keydown`/`touchstart` trên `document`) để tự phát lại. KHÔNG dùng `{ once: true }` — `play()` thất bại lần nữa thì `audioError` giữ nguyên `true`, effect không chạy lại, và `once` đã tháo listener.
95. **Nút "phát tiếp" KHÔNG phải đường cheat, nhưng tự phát vẫn tốt hơn.** `start()` luôn seek tới vị trí SERVER đang tính nên gọi lại không phát lại đoạn đã qua; không tương tác thì chỉ mất thời gian nghe của chính mình vì đồng hồ ở server. Dù vậy bỏ nút và tự phát ở cú bấm kế tiếp thì học sinh không phải đi tìm gì.
96. **`load()` phải seek SAU khi có metadata.** Gán `currentTime` ngay sau khi gán `src` thì `readyState` còn HAVE_NOTHING — giá trị bị bỏ qua, rồi metadata về và đặt lại 0. Hậu quả: resume giữa một đoạn phát LẠI TỪ ĐẦU đoạn đó (watchdog kéo về sau, nhưng đã nghe lặp mấy giây). Giờ nếu `readyState < 1` thì seek trong `loadedmetadata` một lần.
97. **Test browser phải ĐẶT LẠI attempt trước khi chạy.** Attempt dùng lại từ lần trước đã có `listening_started_at` nên vào thẳng phần Nghe, không qua nút "Bắt đầu" — tức không có gesture, và phép thử "lần vào đầu tự phát được" FAIL oan. Và chạy Chrome KHÔNG có `--autoplay-policy=no-user-gesture-required` mới gặp đúng ca của học sinh.
98. **`exam_links.exam_id` là `on delete restrict` → MỌI đường xoá đề phải dọn link TRƯỚC.**
    Hai chỗ đã sập vì điều này khi thêm bảng: `scripts/delete-exam.ts` chết ở câu delete cuối
    **SAU KHI** đã xoá media (tức dừng ở đúng chỗ không hoàn tác được), và `cleanupExam` trong
    `scripts/lib/exam-fixtures.ts` thất bại **ÂM THẦM** — `.delete()` của supabase-js không
    throw, nên một suite tạo link rồi gọi nó sẽ để lại NGUYÊN cả đề trên DB mà không dòng nào
    báo. Cùng loại bẫy với `cleanupAttempt` + trigger `protect_submitted_attempt` (mục 34). Thứ
    tự dọn đúng: **attempt → link → student → đề**.
99. **Link lớp là đường ghi thứ hai vào `exam_attempts` — và nó phải là đường DUY NHẤT.**
    `useCreateAttempts` và `EXPIRY_PRESETS` đã bị xoá khỏi `use-attempts.ts`; attempt giờ chỉ
    sinh trong RPC `join_exam_link`. Dựng lại đường "GV sinh attempt" là có hai luật
    `expires_at` sẽ trôi khỏi nhau, và bản trôi sẽ là bản không ai test. Muốn cho một em thi
    lại thì tạo LINK MỚI (`max_uses = 1` nếu chỉ một em).
100. **Nhớ token join thì PHẢI có đường quên nó, bằng không GV xoá lượt là khoá em ấy ra
    ngoài vĩnh viễn.** Học sinh chỉ có `/j/:slug` trong Zalo. Thấy có token trong
    localStorage là `/j/:slug` chuyển thẳng sang `/t/<token>`, nên khi token chết (GV bấm
    "Xoá lượt") em ấy đi vòng vào màn hình lỗi MÃI và không bao giờ gặp lại form nhập tên.
    `forgetJoinToken(token)` (gọi từ nhánh `InvalidTokenError` của `take-exam.tsx`) quét
    localStorage theo GIÁ TRỊ rồi xoá — trang thi chỉ biết token, không biết slug, và không
    nên biết. **Đừng "cải thiện" thành kiểm token ngay ở `/j/:slug`:** kiểm nghĩa là gọi
    `start-attempt`, mà hàm đó ĐÓNG DẤU `reading_started_at` với đề Reading-only — tức tiêu
    giờ làm bài thật chỉ để kiểm một cái token. Hồi phục hai bước là đúng giá.
101. **"Chặn link" ĐẢO ĐƯỢC, và nút "Mở lại" phải gộp cả GIA HẠN — đừng tách ra.**
    GV chỉ ra đúng lỗ của bản đầu: rút link một chiều + ẩn URL của link đã rút = mất luôn cái
    link đã phát cho 30 em, buộc phát URL mới cho cả lớp. Giờ `revoked_at` là công tắc hai
    chiều (`useBlockLink` / `useReopenLink`), URL luôn hiện với MỌI trạng thái, và mở lại giữ
    NGUYÊN slug. Gộp gia hạn vào cùng lần ghi là bắt buộc: gỡ chặn một mình thì link HẾT HẠN
    vẫn chết, mà hết hạn là cách link chết phổ biến nhất (mặc định 1 giờ, §9) — GV sẽ bấm rồi
    tưởng nút hỏng. Link `full` thì `canReopen` TẮT nút: gia hạn không thêm được lượt nào, và
    một cái nút hứa hão còn tệ hơn không có nút. Gia hạn link KHÔNG cộng giờ làm bài cho ai —
    hạn link chỉ gác việc VÀO, deadline section tính từ mốc của chính attempt.
102. **Tên ví dụ trên trang nhập tên là RÒ CREDENTIAL.** Bản đầu của `/j/:slug` viết
    *"Ví dụ: Nguyễn Văn An"*, và roster thật có em **"Nguyễn Văn A"** — chuỗi con. Nhập lại
    đúng tên là vào lại được bài, nên một cái tên Việt trông như thật ở đó là gợi ý credential,
    đúng thứ quyết định #2 cấm. Phép thử browser bắt được (`DOM KHÔNG chứa tên trong roster`);
    typecheck, lint và 46 suite đều xanh với nó. Nói LUẬT, đừng cho ví dụ.
103. **`supabase/tests/practice-mode.sql` (phase 01) từng insert PLAIN vào `score_conversion`,
    ăn theo tiền đề "bảng luôn RỖNG sau `db:reset`".** Tiền đề đó đã SAI kể từ mục 4.60
    (2026-08-01, bảng mang SỐ THẬT làm steady state) — phase 01 viết trước hoặc không để ý
    thay đổi đó. Triệu chứng: `npm run test:practice` chạy ĐƠN LẺ hoặc ngay sau `db:reset` (bảng
    rỗng) thì xanh; chạy trong `verify:all` SAU khi đã `npm run seed:scores` thì chết ngay ở
    dòng insert với `duplicate key value violates unique constraint "score_conversion_pkey"`,
    và toàn bộ chuỗi `&&` phía sau (kể cả `verify:practice-fn`/`verify:practice-flow`/
    `verify:practice-scope`) không chạy được nữa — trông như lỗi ở suite luyện tập, nhưng gốc
    nằm ở dòng insert này. Sửa bằng `on conflict (section, raw_correct) do update set scaled =
    excluded.scaled`: vì cả file chạy trong MỘT transaction kết thúc bằng `rollback`, 6 hàng bị
    ghi đè TẠM trong lúc test chạy sẽ tự về đúng giá trị thật khi rollback — không cần
    snapshot/restore tay như các suite TS (mục 4.60/4.61), transaction lo việc đó miễn phí. Bài
    học rộng hơn: **mọi chỗ insert tay vào `score_conversion`, kể cả SQL lẫn TS, phải giả định
    bảng CÓ THỂ đang mang số thật** — đừng lặp lại giả định "bảng rỗng" của phase 01.
104. **`verify-grade-attempt.ts` có một phép thử clamp biên (`deadline − 29s` trong grace 30s)
    thỉnh thoảng FAIL khi chạy trong `verify:all` đầy đủ, nhưng LUÔN PASS khi chạy riêng
    (`npm run verify:grade-attempt`).** Biên 1 giây giữa "còn tính" và "hết grace" quá sát so
    với độ trễ round-trip thật khi máy đang tải nặng (chạy nhiều `verify:all` liên tiếp, edge
    runtime + Postgres cùng bận) — đây là FLAKINESS TIMING đã có từ trước, không liên quan gì
    tới luyện tập. Thấy nó thì chạy lại suite đó riêng trước khi nghi code vừa sửa.

## 5. Đang CHẶN — cần user

| Việc | Chặn gì |
|---|---|
Nhập 1 đề THẬT vào Excel | Chỉ để dùng thật; phase 05–07 test được bằng fixture |
Đổi mật khẩu DB | Sau khi không cần chạy migration nữa |
Deploy Edge Function | Cần PAT — xem phase-01 → "Deploy Edge Function KHÔNG cần supabase login". **Deploy MỘT LẦN ở cuối**, không phải mỗi phase |

**Bảng `score_conversion` ĐÃ NẠP SỐ THẬT** (2026-08-01, GV cung cấp) — 202 dòng, ở LOCAL.
Nguồn: `seed/score-conversion.csv` (gitignore, không commit). Nạp lại: `npm run seed:scores`.
Sửa sau đó: trang GV **Bảng điểm** (`/teacher/scores`) — lưu là chấm lại điểm đã chấm luôn.
REMOTE **chưa nạp** — chạy `npx tsx scripts/import-score-conversion.ts seed/score-conversion.csv --remote` trước lần thi thật.

Bất biến CŨ "bảng cố ý để rỗng" **đã hết hiệu lực**. Đừng khôi phục nó: xem mục 4.60.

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
- **`el.click()` gọi từ `page.evaluate` KHÔNG tạo user activation.** Nó chạy handler React nên
  trông như bấm thật, nhưng mọi API bị gate bởi cử chỉ người dùng — `clipboard.writeText`,
  `audio.play()` — vẫn reject. Phép thử sẽ FAIL vì lý do khác hoàn toàn với cái nó định đo. Cần
  cử chỉ thật thì lấy ElementHandle (`page.$$`) rồi `handle.click()`.
- **`overridePermissions([..., 'clipboard-write'])` của puppeteer KHÔNG đủ trên Chrome 142.** Nó
  map sang descriptor `clipboardSanitizedWrite`, và `navigator.permissions.query({name:
  'clipboard-write'})` vẫn trả `denied` → `writeText` ném `NotAllowedError` kể cả khi có cử chỉ
  thật. Cấp thẳng qua CDP mới được:
  ```js
  const cdp = await browser.target().createCDPSession()
  await cdp.send('Browser.grantPermissions', {
    origin: BASE, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
  })
  ```
  Đã đo bằng một script dò riêng — đừng đoán giữa "app hỏng" và "quyền thiếu", `permissions.query`
  trả lời trong một dòng.
- **`curl http://127.0.0.1:5173` trả 000 dù dev server đang sống.** Vite bind `localhost` (IPv6
  `::1`) chứ không bind 127.0.0.1, nên vòng chờ "server lên chưa" phải gọi `http://localhost:5173`.
  Kiểm sai ở đây làm tưởng server chết rồi bật thêm một bản thứ hai ở port 5174.

## 7. v1 đã xong — việc tiếp theo

Phase 01–09 hoàn tất. `verify:all` 31 suite, exit 0. Bản review phase 01–05 đã đóng
(xem [báo cáo](../reports/reviewer-260731-0837-phase-01-05-audit.md)).

**Trước khi thi thật, hai việc CHỈ USER làm được:**

1. **Bucket `exam-media` trên remote có đúng private không** — control duy nhất giữ NEVER #5.
2. **Tắt Vercel preview deployment TRƯỚC lần deploy đầu.** Preview URL là public.

Và ba việc theo thứ tự:

3. Nạp `score_conversion` lên REMOTE: `npx tsx scripts/import-score-conversion.ts seed/score-conversion.csv --remote`.
   LOCAL đã nạp rồi. Validator từ chối bảng tuyến tính `raw × 5` (mục 4.41).
4. Nhập một đề THẬT — hai đường, cùng parser + validator:
   · **Web:** Đề thi → Nhập đề (tải file mẫu, chọn .xlsx + thư mục media). Xem §10.
   · **CLI:** `npm run import:exam -- de.xlsx --media <dir> --title "..."` — đường duy nhất
     chạy được với `--remote`, và đường duy nhất dùng `ffprobe`.
   Sai thì `npm run delete:exam <exam_id>` rồi nhập lại.
5. Deploy Edge Function (**10 function** — mọi thư mục trong `supabase/functions/` TRỪ
   `dev-skip-listening`, xem mục 7 vì sao) + `supabase config push`. Xem phase-01.
   `join-exam` là function thứ 10, thêm 2026-08-05. **`config push` là BẮT BUỘC với nó**:
   không đẩy `[functions.join-exam] verify_jwt = false` lên thì Kong đòi JWT và học sinh
   nhận 401 ở đúng cửa vào, trong khi function đã deploy và trông như bình thường.

**Ngoài phạm vi plan này** (CLAUDE.md §5, §12): pipeline AI extract để nhập đề tự động,
và ngân hàng câu hỏi tự soạn + random hoá đề.

Hai thứ CỐ Ý không làm, lý do đã ghi tại chỗ:

- **M16 (rate limit)** — brute-force token là bất khả (2^122). Đường còn lại là loop
  `start-attempt` bằng token HỢP LỆ, và nó chỉ tự làm chậm chính em đó.
- **`db.network_restrictions = false`** — allow-list CIDR với IP nhà động là tự khoá mình ra
  ngoài đúng lúc đang chuẩn bị đề. Lý do đầy đủ nằm trong `supabase/config.toml`.

## 8. Kiểm phase 07 bằng tay

Đề seed (`supabase/seed.sql`) là Reading-only nên không chạm được nhánh Nghe. Muốn thử tay thì
dựng đề có audio bằng `ffmpeg` + `import_exam` — cách làm nằm trong
`scripts/verify-listening-payload.ts` (đề 1 part), hoặc dựng 4 part ngắn (8/6/10/6s) để chạy
hết trong ~30 giây.

Script browser (`puppeteer-core` + Chrome của máy) sống ở thư mục tạm, KHÔNG trong repo — xem
§6 dòng cuối. Ba script đã dùng: màn hình chờ → phát liền mạch → chuyển section; reload giữa
Part 3; và nộp bài.

## 9. Kiểm phase 08 bằng tay

`npm run dev` → `http://localhost:5173/teacher/login` → đăng nhập (bảng tài khoản ở §3).

1. **Học sinh** → dán vào textarea (mỗi dòng một em, `Họ tên` hoặc `Họ tên, mã HS, lớp`; dán từ
   Excel ra tab cũng được) → preview phải hiện đúng số hàng TRƯỚC khi bấm.
2. **Đề thi** → `Sinh link & theo dõi` → `Chọn N em chưa có lượt` → `Sinh N link`.
   Hạn mặc định là 1 giờ, cố ý — GV phải chủ động chọn dài hơn.
3. Mở một link trong tab khác → bảng theo dõi chuyển em đó sang "Đang làm" (tự cập nhật 30s, hoặc
   F5 cho nhanh).
4. Đăng nhập bằng tài khoản còn lại → phải KHÔNG thấy đề và học sinh của tài khoản kia.

Hai script browser đã dùng (thư mục tạm): `drive-teacher.mjs` (34 phép thử: guard route → dán 30
HS → sinh 30 token → mở link → status đổi) và `drive-second-teacher.mjs` (11 phép thử: cách ly
giữa hai GV). `drive-teacher.mjs` ghi 30 học sinh vào DB local và KHÔNG tự dọn — chạy xong thì
`npm run db:reset`, hoặc xoá tay bằng `delete from students where full_name like 'Lớp <STAMP> HS %'`
(kèm xoá attempt của các em đó trước, vì FK `restrict`).

## 10. Kiểm trang nhập đề bằng tay

`npm run dev` → đăng nhập → **Đề thi** → **Nhập đề**.

1. **Tải file mẫu** → mở bằng Excel. Có 4 dòng mẫu ở mỗi sheet + sheet Hướng dẫn, và ghi chú hover trên các header khó đoán (`order`, `audio_file`, `opt_d`, `answer_check`).
2. Xoá dòng mẫu, điền đề thật, lưu.
3. Chọn file .xlsx → bảng đối chiếu hiện ngay: số câu / group / file audio từng part so với hằng số §3. Lỗi nào cũng kèm **số dòng Excel**.
4. Chọn cả thư mục media → trình duyệt tự đo độ dài từng file audio. Panel nói rõ thiếu file nào, và file nào chọn mà đề không dùng (thường là tên trong Excel gõ sai).
5. **Hoặc** dùng panel "cắt một băng dài thành 54 file": chọn một .mp3 chứa cả bài nghe → máy dò khoảng nghỉ, suy ra biên từng nhóm, cắt sẵn 54 file kèm thẻ `<audio>` để nghe lại. Bấm **Đồng ý** thì chúng GỘP vào danh sách media (ảnh vẫn chọn riêng). Chưa có gì lên bucket trước bước đó.
6. Bấm **Nhập đề** → upload media rồi ghi. Đề mới ở trạng thái CHƯA mở.

Cắt bằng dòng lệnh (nhận cả .m4a/.wav, và có bước sửa mốc bằng tay):
```bash
npm run cut:audio -- --in bang.mp3 --xlsx de.xlsx --cue cue.tsv          # đề xuất mốc
npm run cut:audio -- --in bang.mp3 --xlsx de.xlsx --cue cue.tsv --cut --out media/
```

Script browser: `drive-import-page.mjs` và `drive-tape-cutter.mjs` (thư mục tạm). Fixture băng giả sinh bằng `buildFakeTape()` — WAV PCM viết trực tiếp, cấu trúc đúng §3 nên mốc biên biết TRƯỚC, test so được mốc dò ra với mốc đúng.

Code nằm ở đâu: `import-exam/index.ts` chỉ định tuyến + xác định GV (và giữ `action=upload`, vì nó sinh `examId` mà bước ghi dựa vào); đọc Excel ở `read-workbook-action.ts`; ghi DB ở `write-exam-action.ts`; `summarise.ts` là hàm validate DÙNG CHUNG cho cả `read` và `import` — sửa luật ở một chỗ, hai bước không thể nói khác nhau. Phía client, điều phối ba bước ở `use-exam-import.ts`, route chỉ còn JSX.

## 11. Kiểm phase 09 bằng tay

Cần `score_conversion` có dữ liệu, bằng không `submit-attempt` trả 503 `score_table_missing`
(đúng thiết kế — xem mục 4.22). Bảng giả để thử local:

```sql
insert into score_conversion (section, raw_correct, scaled)
select s, r, case when r = 0 then 5 when r = 100 then 495
            else greatest(6, least(490, round(10 + r * 4.7 + sin(r/8.0)*3))) end
from generate_series(0,100) r, (values ('listening'),('reading')) as x(s)
on conflict do nothing;
```

1. Mở `/t/00000000-0000-4000-8000-0000000000ff`, làm bài, nộp → thấy điểm + số câu đúng
   theo part, và một dòng nói đáp án chưa mở.
2. GV → **Đề thi** → `Sinh link & theo dõi` → **Bảng điểm**. Bấm *Mở xem lại* → hộp xác
   nhận nói còn bao nhiêu em chưa nộp.
3. F5 trang học sinh → thấy đáp án đúng, giải thích, transcript.
4. *Tải CSV* → mở bằng Excel, tiếng Việt phải đúng.

Script browser: `drive-results.mjs` (43 phép thử, thư mục tạm) — nó grep cả DOM lẫn
**network** để chắc rằng nhánh khoá không lộ gì.

## 12. Kiểm trang sửa đề bằng tay

`npm run dev` → đăng nhập → **Đề thi** → **Xem & sửa** (`/teacher/exams/:examId/edit`).

1. Trang hiện lưới câu bên trái (tô theo **chưa sửa / đã sửa chưa lưu / vừa lưu** — KHÔNG phải
   đúng/sai), nội dung bên phải, lọc theo Part.
2. Sửa một ô bất kỳ → nhãn "chưa lưu" hiện, nút **Lưu nhóm này** bật. Rời trang lúc này phải bị
   trình duyệt hỏi lại.
3. Bấm Lưu → F5 → nội dung mới còn nguyên.
4. Đổi **đáp án** một câu rồi Lưu → hiện hộp *"Đáp án vừa đổi"* kèm nút **Chấm lại N bài**.
   **Điểm KHÔNG đổi cho tới khi bấm** — đó là chủ đích, không phải bug.
5. Mở đề ở trang Đề thi rồi quay lại → banner đỏ, mọi ô khoá, không nút Lưu nào bấm được.
   Server cũng từ chối (409) nếu gọi thẳng.

**Chấm lại KHÔNG gọi `grade_attempt`.** Hàm đó `return` sớm khi attempt đã `submitted` (điều kiện
để cron chạy 5 phút/lần mà vô hại), nên gọi lại nó không làm gì cả — cùng bức tường mà
`remap_scaled_scores` đã đụng. `regrade_exam_answers` làm lại ĐÚNG bước đã đổi: `is_correct` (chỉ
trên câu `is_correct IS NOT NULL` — tức đã qua clamp) → raw → scaled. Câu gửi muộn VẪN không được
tính sau khi sửa đáp án; `supabase/tests/edit-exam-group.sql` có phép thử riêng cho chỗ đó.

**`action=read` là lối ra THỨ HAI của `correct_answer`** (lối thứ nhất: `get-result`). Gác duy
nhất là quyền sở hữu đề, kiểm ở `edit-exam/index.ts` TRƯỚC khi vào action. `verify:edit-exam` test
cả hai chiều — chủ đề phải thấy, GV khác phải không.

**Media ghi path MỚI** `{examId}/{uuid}-{tên}`, không đè. Thứ tự: upload → ghi DB → server xoá file
cũ theo `orphaned_media` do RPC trả về. Client không có đường xoá, và không nên có.

Script browser: `check-edit-exam.mjs` (thư mục tạm, `puppeteer-core` + Chrome của máy).

Code nằm ở đâu: `edit-exam/index.ts` xác định GV + kiểm sở hữu + định tuyến 4 action; đọc ở
`read-exam-action.ts` (dùng lại `fetchExamForReview` — KHÔNG viết danh sách cột mới, để
`_shared/exam-payload.ts` vẫn là file duy nhất chứa `correct_answer` trên đường ra); ghi ở
`save-group-action.ts`; luật validate đường sửa ở `validate-group-edit.ts` (KHÔNG dùng lại
validator của importer — nó gắn với `excelRow` và `answerCheck`, hai thứ trang sửa không có).
Phía client: `use-exam-editor.ts` điều phối, `group-dirty-state.ts` là logic thuần
(`verify:edit-dirty-state` chạy offline), route chỉ còn JSX.

## 13. Bẫy đã trả giá ở bản review trang sửa đề

**`onSuccess` của một mutation KHÔNG được đọc lại state.** `use-exam-editor.ts` bản đầu
gọi `drafts.get(groupId)` trong `onSuccess`. GV gõ tiếp trong lúc request lưu đang bay
thì `drafts` đã là bản MỚI — `onSuccess` ghi bản mới đó vào cache như "bản gốc đã lưu"
rồi xoá nháp. Kết quả: nhóm hiện SẠCH, nút Lưu tắt, lưới báo "không có thay đổi chưa
lưu", trong khi phần gõ thêm CHƯA TỪNG lên server. F5 là mất, không một dấu hiệu nào.

Typecheck, lint và cả 41 suite đều XANH với bug này. Chỉ dựng lại được bằng browser
thật: hoãn request `action=save-group` 3 giây rồi gõ tiếp giữa chừng
(`race-check.mjs`, thư mục tạm). Luật rút ra: **`mutationFn` phải trả về đúng thứ nó đã
gửi, và `onSuccess` chỉ dùng thứ đó.** Xoá nháp chỉ khi nháp VẪN là object đã gửi (so
bằng tham chiếu — mọi lần sửa đều dựng object mới).

`verify:edit-dirty-state` có guard ĐỌC SOURCE chặn tái phát, và guard đó đã được kiểm
bằng cách tái dựng bản lỗi (phải FAIL) rồi khôi phục (phải XANH).

**Đếm cái mình thực sự chạm, không đếm cái mình định chạm.** `regrade_exam_answers` bản
đầu trả `regraded` = số bài đã nộp, nhưng UPDATE bỏ qua bài thiếu dòng quy đổi → báo
"chấm lại 30 bài" trong khi mới chạm 25. Giờ dùng `get diagnostics ... row_count` và trả
thêm `skipped`; trang GV hiện cảnh báo đỏ khi `skipped > 0`.

**`npm run verify:all | tail -25` che mất exit code** — exit trả về là của `tail`, luôn
0. Một lần chạy đỏ suýt được báo là xanh. Dùng `set -o pipefail`, hoặc ghi ra file rồi
đọc, đừng pipe.

## 14. Phần mở đầu bài nghe (chỉnh âm lượng + directions)

Trước khi đồng hồ chạy, học sinh đi qua hai bước: **chỉnh âm lượng** (nghe lại thoải mái)
→ **directions** (phát một lượt) → **Bắt đầu làm bài**.

**`listening_started_at` KHÔNG dời.** Nó vẫn chỉ đóng dấu ở `start-listening`, tức nút
CUỐI. Nên timeline (`listening-timeline.ts`), deadline, clamp, `grade_attempt`,
`stall_credit` đều KHÔNG bị đụng — phần mở đầu nằm hoàn toàn trước mốc đó. F5 giữa
chừng chỉ đưa về màn hình đầu, không mất giây nào.

**Hai file dùng chung MỌI đề, path CỐ ĐỊNH trong bucket, KHÔNG có trong DB:**
`_intro/volume.mp3` và `_intro/directions.mp3` (hằng số ở `_shared/signed-urls.ts`).

```bash
npm run upload:intro -- templates/audio_check.mp3 templates/p1_instruction.mp3
npm run upload:intro -- <am-luong.mp3> <directions.mp3> --remote
```

Không cột, không bảng, không migration. Đổi file = upload đè, không deploy lại.

**Vì sao không để hai file trong source code:** `directions.mp3` là giọng đọc trong đĩa
ETS — nội dung sách có bản quyền (NEVER #6). `.gitignore` chặn `*.mp3` chính vì việc
này: history không xoá được, bucket thì dọn được. File nguồn để ở `templates/` (đã bị
gitignore).

**Thiếu file là hợp lệ.** `signMediaPaths` bỏ qua path không tồn tại (không ném), nên
`intro.volumePath`/`directionsPath` về `null` → client bỏ bước đó. Không có file nào →
luồng y hệt trước khi có tính năng này.

**Phần mở đầu NGOÀI `audioSegments`.** Nhét vào đó là dịch toàn bộ mốc timeline đi vài
phút và mọi phép resume/clamp sai theo mà không có gì báo. `verify:listening-payload` có
phép thử riêng: `audioSegments` không được dài thêm.

**Nút cuối LUÔN bấm được**, không chờ `ended` của directions. File hỏng / mạng đứt /
trình duyệt từ chối `play()` đều có thật — chờ một sự kiện có thể không bao giờ tới
nghĩa là học sinh KẸT giữa buổi thi. Đồng hồ chưa chạy nên bấm sớm cũng không lợi gì.

**Nút đầu không còn chờ preload** khi có phần mở đầu: đoạn Part 1 tải nền trong lúc học
sinh nghe hai đoạn kia.

Kiểm tay: reset attempt (`listening_started_at = null, status = 'pending'`) rồi mở link.
Script browser: `intro-check.mjs` (thư mục tạm) — 14 phép thử, gồm cả "mốc vẫn NULL ở
từng bước".

## 15. Cắt băng: neo từ CUỐI, và file 1 bắt đầu ở CÂU 1

**Đảo ngược so với bản trước.** File 1 từng cố ý bắt đầu ở 0:00 để GIỮ phần đọc yêu cầu —
lúc đó băng là nơi DUY NHẤT học sinh nghe được nó. Từ khi có phần mở đầu (§14), directions
là file riêng, nên giữ lại trong file 1 nữa là nghe HAI LẦN. Đo trên `Test_01.mp3`: câu 1
ra **125s** thay vì ~30s.

**Đếm NGƯỢC từ cuối băng.** Hai đầu băng không cân về độ tin cậy: đầu băng có directions
dài ngắn tuỳ đề và kèm một khoảng nghỉ ví dụ; cuối băng LUÔN là câu 100. Bản trước phải
THỬ lần lượt 0 rồi cuối từng khoảng lặng trong 8 khoảng đầu để tìm mốc nào còn đúng 100 —
một vòng dò với hằng số 8 rút ra từ đúng một cuộn băng. `anchorFromEnd` lấy thẳng 100
khoảng nghỉ CUỐI: thừa bao nhiêu ở đầu tự rơi ra ngoài, không cần dò.

**Nhưng `anchorFromEnd` một mình chưa đủ.** Nó cho mốc "hết khoảng nghỉ dài cuối trước câu
1" = 1:05.7 trên băng thật — đó mới là hết phần nghỉ VÍ DỤ. Sau đó còn ~30s đọc "Part 1
Directions", và khe hở giữa chúng chỉ ~1.6s, dưới ngưỡng dò 3s nên không thấy.

**DÒ HAI LẦN, HAI NGƯỠNG.** Đếm 100 khoảng nghỉ TRẢ LỜI cần ngưỡng thô (3s); tìm khe hở
trước câu 1 cần ngưỡng mịn (`FINE_SILENCE_SECONDS = 1.2`). Một ngưỡng cho cả hai thì hoặc
đếm ra 163 khoảng, hoặc không thấy khe hở nào. `firstFileStart` lấy khoảng lặng mịn CUỐI
CÙNG trước khoảng nghỉ trả lời của câu 1.

Ngưỡng 1.2 nằm giữa hai dải đo được: khe hở TRƯỚC một câu là 1.3–1.6s, khe hở GIỮA bốn
lựa chọn trong cùng câu là 0.7–0.9s.

**ĐÃ THỬ VÀ SAI: suy mốc từ độ dài file anh em** (`boundaries[0] − file cùng part dài
nhất`). Ra 90.3s, SỚM 8.7s so với mốc thật 99.0s — các file Part 1 chênh nhau tới 6.5s
(27.6–34.1s), quá thô để định vị, và câu 1 thật ra NGẮN HƠN mọi file anh em (25.4s). GV
nghe ra ngay ("part 1 bắt đầu ở 1:37 hơn tí"). Đừng làm lại cách đó.

Kết quả trên `Test_01.mp3`: mốc **99.0s**, file 1 = **25.4s**. Ba lần lặp: 125s → 58.7s →
34.1s → 25.4s.

**Thiếu danh sách mịn → lùi về mốc an toàn, KHÔNG đoán.** `firstFileStart` nhận
`fineSilences` là tham số; caller không truyền thì giữ mốc `anchorFromEnd` (sai về phía
vô hại: file 1 ôm thêm directions, không bao giờ cắt vào câu 1).

**Fixture `build-fake-tape.ts` có `leadInGap` (1.3s)** mô hình đúng khe hở đó — không có
nó thì `firstFileStart` không có gì để tìm và phép thử mất hết ý nghĩa.

**Directions của Part 2/3/4 VẪN nằm trong file đầu của part đó** — đó là chủ đích (§6,
băng chạy liền mạch). Đo được: Part 2 file đầu 46.9s vs file sau 20.5s. Chỉ Part 1 mới bị
trùng, vì chỉ Part 1 có file directions riêng ở phần mở đầu.

`--start` vẫn có, dùng khi phép suy ra sai (ví dụ băng có lời kết sau câu 100).
