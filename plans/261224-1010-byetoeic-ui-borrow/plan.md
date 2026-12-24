---
title: "Mượn bố cục + tương tác byetoeic (H1–H4, chế độ Luyện tập, trang chủ gọn)"
description: "Đợt 1: player nghe, hub, trang đề, Theo Part. Đợt 2: nền ấm, card + dialog chọn chế độ, chế độ Luyện tập, Câu sai, panel lịch sử, trang chủ gọn."
status: in-progress
priority: P2
effort: 63h
branch: feat/byetoeic-ui-borrow
tags: [feature, frontend, backend, database]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-24
---

# Mượn bố cục + tương tác byetoeic

Thiết kế gốc đợt 1: [biên bản brainstorm](../reports/brainstorm-261222-0929-muon-ui-ux-byetoeic.md). Tiêu chí nghiệm thu:
[evidence/study-context.json](evidence/study-context.json) (orchestrator gộp list cuối file này vào). Luật: [CLAUDE.md](../../CLAUDE.md)
§2 (#2, #5–#8), §6, §7, §8, §11. Ảnh mẫu byetoeic: chỉ mượn BỐ CỤC, giữ token/font, chữ tiếng Việt tự viết, ảnh không vào repo.

## Decisions (đã chốt với user, KHÔNG mở lại)
- **Đợt 1 (01–05, đã làm):** D1–D8 của biên bản; Q1 `/dictation` card mới một nút; Q2 panel ẩn dưới `lg`; Q3 đề trước/sau
  theo thứ tự hub; Q4 chip tag kèm số đề; Q5 tốc độ nhớ trên máy; Q6 phím Alt (P/J/,/./A/B/X); Q7 hub card ngang; planner
  (a)(b)(d)(e)(f); U1 ẩn tag 0 đề; U2 kết quả dictation giữ đường về Theo Part. `practice_attempts.parts integer[]`.
- **Đợt 2 (E/F):** E1 nền light `#fbfaf9` toàn app, card trắng viền ấm, dark giữ. E2 card bo ~20px, pill trạng thái,
  meta có icon, 2 nút to Thi thử/Luyện tập; tên đề + ô xám là link trang đề. E3 dialog "Chọn chế độ" tab Luyện thi (= hành
  vi hiện tại: Full test + Thi theo Part → setup) / Luyện tập (info + chọn Part + tiến độ + Làm lại từ đầu). E4 trang đề
  giữ, 2 card cũ → 2 nút mở cùng dialog. E5 `/dictation` + kệ trang chủ dùng vỏ card mới.
  F1 chế độ Luyện tập: "câu còn lại" = câu CHƯA làm ở Luyện tập (sai đã kiểm cũng tính là làm); phản hồi sau mỗi câu
  (nhóm 1 câu) / sau "Kiểm tra" (Part 3/4/6/7): đáp án, giải thích, transcript; Nghe = player tự do, không đồng hồ; kết quả
  TÁCH RIÊNG (không vào `practice_attempts`, H3 % theo Part, "Điểm cao nhất", trang GV); chấm ở server.
- **Đợt 3 (G, thay E2 chỗ xung đột):** G1 ô xám = hoạt động mới nhất của 2 chế độ (Luyện tập: % đã làm, "Luyện tập · Part 1",
  "1/6 câu · Hôm nay"; Thi thử full: điểm/990; Thi thử part: % đúng); pill Chưa làm/Đang làm/Đã xong. G2 nút "Tiếp tục"
  (đặc, success, đứng đầu) chỉ khi phiên Luyện tập mới nhất còn câu → thẳng route study. G3 hàng link Lịch sử (n) · Câu sai
  (trang mới: câu có lần trả lời GẦN NHẤT sai, cả 2 chế độ) · Ghi chú (n) (thẻ sổ từ của đề → `/vocab?exam=`). G4 panel
  "Lịch sử luyện đề": thu gọn được (ĐẢO planner (c)), 3 ô số, lọc Tất cả/Thi thử/Luyện tập, nhóm theo ngày, Tiếp tục; ẩn
  dưới `lg`. G5 `/history` có phiên Luyện tập + cùng lọc. G6 có PHIÊN Luyện tập; tái dùng phiên dở cùng (đề, parts).
- **Đợt 4 (K, trang chủ):** K1 banner tên + chip chuỗi ngày hiện tại/dài nhất (ngày có Thi thử nộp, câu Luyện tập, nghe
  điền từ, ôn từ; ranh giới `Asia/Saigon`) + MỘT CTA (Tiếp tục nếu có phiên dở, không thì Thi thử). K2 6 ô "Vào luyện nhanh"
  thay quick-links. K3 "Tiến độ học tập" tab Hôm nay/7/30 ngày/Tất cả (thời gian học, câu đã luyện, từ đã ôn, đoạn nghe).
  K4 mục tiêu ngày CỐ ĐỊNH (Đọc 30 câu, Nghe 30 câu, Từ vựng 20, Nghe điền từ 3 đoạn) + "còn N" + một dòng nhắc; gộp K3+K4
  một card. K5 "Tiếp tục học" (phiên dở + ôn từ đến hạn) + kệ đề ở cuối; xoá hero/welcome/stats/quick-links/vocab-review.
- **Planner chốt đợt 2–4 (user có thể bác):** P1 token `--muted/--secondary/--accent/--input` cũng chuyển xám ấm (ô xám +
  tab hiện rõ trên card trắng). P2 `practice-study` gate `is_disabled` MỌI action kể cả `reset`. P3 Câu sai (`practice-exam
  ?action=wrong`) gate `is_disabled` — hiện nội dung hiện tại như tab Đáp án; xem lại từng lượt vẫn qua `/history` (§8 giữ).
  P4 Kiểm tra cần chọn ĐỦ câu của nhóm; "Bỏ qua" sang nhóm kế không lưu. P5 Làm lại từ đầu: xoá đáp án Luyện tập các Part
  đó + ĐÓNG phiên mở giao Part (phiên cũ giữ snapshot cho lịch sử); Bắt đầu sau đó = phiên mới; Câu sai rơi về đáp án Thi
  thử. P6 Part đã làm hết → không tạo phiên, màn "đã làm hết" + Làm lại. P7 `study_sessions.exam_id` RESTRICT + `delete-exam`
  chặn như lượt luyện tập. P8 thời gian Luyện tập = giây client đo mỗi nhóm, server kẹp [0, 900], chỉ hiển thị. P9 route
  `/study` KHÔNG chặn rời trang (lưu mỗi nhóm) → có breadcrumb. P10 kệ trang chủ ẩn hàng link; card `/dictation` chỉ tiêu
  đề + meta + 1 nút. P11 ô Nghe/Đọc trang chủ → study Part 1–4/5–7 trên "đề gợi ý" (phiên dở, không thì đề mới nhất).
  P12 chuỗi ngày: hôm nay chưa làm vẫn giữ chuỗi tới hôm qua. P13 nhật ký ôn từ mới, backfill 1 sự kiện/thẻ từ
  `last_review_at`. P14 hàng Luyện tập ở `/history`: dở → Tiếp tục, xong → trang đề (không trang chi tiết phiên).
- **User duyệt 2026-12-24:** P1–P14 giữ nguyên. Câu sai CHẤM LẠI theo đáp án hiện tại (không dùng is_correct đã lưu;
  điểm lượt cũ + % theo Part vẫn theo lúc chấm). Link Câu sai không số; số đếm card/panel tính trên ≤ 200 lượt gần nhất;
  chưa làm "chỉ luyện câu sai". Cách chạy: commit đợt 1 → 06 ∥ 07 → DỪNG cho user xem trình duyệt → 08 ∥ 09 ∥ 10.
- **User 2026-12-24 (khi đang làm 09):** GIỮ ảnh mèo `src/assets/home-hero.svg` — đặt trong banner chào trang chủ mới ("không linh vật" chỉ là không chép linh vật/XP của byetoeic). BỎ khối "Bộ đề luyện tập" (kệ đề) khỏi trang chủ → còn 4 khối; vào đề qua `/practice`. Mèo làm lại thành SVG động nền trong suốt (sticker viền kem) cho dải cam; thêm footer chung `app-shell-footer.tsx` + đệm đáy cho vùng nội dung (cả trang GV).
- **User 2026-12-24 — trang chủ v2 theo ảnh mẫu:** banner nền đào sáng (lời chào, tiêu đề, chuỗi ngày, mèo + laptop, KHÔNG nút CTA); "Bắt đầu luyện tập" ô Thi thử to + 5 ô pastel; thẻ Tiến độ THEO KỲ (vòng = thời gian học, 4 dòng Đọc/Nghe/Từ vựng/Nghe điền từ so mục tiêu × số ngày) cạnh thẻ Mục tiêu HÔM NAY (Hoàn thành x/4); GIỮ Tiếp tục học bên dưới; chỉ trang chủ, không đổi thanh bên, không chuông.
- **User 2026-12-24 — hub `/practice` v2 theo ảnh mẫu:** giữ cách đếm card (hoạt động mới nhất G1), chỉ đổi giao diện; giữ hàng link Lịch sử/Câu sai/Ghi chú (thu nhỏ); 2 nút/card (Thi thử + Bắt đầu/Tiếp tục luyện tập; xong → Xem kết quả + Luyện lại); cột phải = "Tổng quan luyện đề" (Đang làm/Đã hoàn thành/Chưa làm + tiến độ chung) + "Lịch sử gần đây" 3–5 mục, bỏ tab lọc + thu gọn (lọc ở `/history`). Responsive là ưu tiên.
- **User 2026-12-24 — `/dictation` v2 theo ảnh mẫu:** header có ô icon + mô tả, tab pill; card đề: tiến độ = số ĐOẠN nghe đã làm / tổng đoạn Part 1–4 (ảnh ghi "câu" là lỗi mẫu), nút Bắt đầu/Tiếp tục nghe (vào thẳng đoạn chưa làm đầu tiên) / Xem kết quả; action `dictation-segments exam-progress` + migration `20261224140000`. Thêm: khung app dùng drawer dưới `lg`, thanh bên mặc định thu gọn dưới 1280.
- **User 2026-12-24 — `/vocab` v2 theo ảnh mẫu + xuất xlsx:** 4 ô (Tổng / Đến hạn ôn / Đang học / Đã ghi nhớ — loại trừ nhau, cộng lại = tổng), banner ôn hôm nay, tab Từ vựng / Flashcard / Thống kê (Thống kê đơn giản: số lần ôn 14 ngày + phân bố trạng thái, RPC mới `20261224150000`), cột bộ từ bên trái, bảng có lọc trạng thái + sắp xếp, tìm cả nghĩa/câu ví dụ. BỎ từ loại, BỎ ô tick (thao tác từng thẻ qua menu ⋯). Xuất xlsx theo bộ lọc đang xem (mọi trang), file do server (function `vocab`) tạo. Giữ câu ví dụ + đề nguồn thành dòng phụ.
- **User 2026-12-24 — `/history` v2 theo ảnh mẫu:** header + 3 ô (Tổng lượt luyện / Đề thi đã làm / Buổi nghe điền từ — ô này CHỈ đếm, bấm sang `/dictation/history`, danh sách không trộn dictation); tab Tất cả / Thi thử / Luyện tập; lọc thời gian, loại (Toàn đề / Nghe = chỉ Part 1–4 / Đọc = chỉ Part 5–7), trạng thái, tìm tên đề; nhóm theo ngày, dòng có vòng c/t, trạng thái, Độ chính xác hoặc Điểm, nút Xem chi tiết / Tiếp tục / Xem kết quả.
- **User 2026-12-24 — mở lại dark mode theo bảng màu mới:** `.dark` lấy nền #0F172A, thẻ #1F2937, viền #334155, chữ #E5E7EB, nhấn tối #3B2B26, chính #C95439; cặp nào dưới 4.5:1 thì chỉnh nhẹ (chữ cam trên nền tối dùng tông sáng hơn). Light mode GIỮ token hiện tại (cam hiện tại đạt 4.5:1 với chữ trắng, #C95439 chỉ ~4.4:1). Sổ từ + Lịch sử rà dark sau khi hai trang đó xong.
- **User 2026-12-24 — tách Đáp án / Giải thích / Từ vựng trên khung câu hỏi dùng chung (Luyện tập, Câu sai, tab Đáp án, xem lại lượt nộp):** tách từ văn bản `explanation` hiện có theo nhãn (Dịch câu hỏi / Giải thích / Căn cứ / Dịch bài đọc|nói / Từ vựng — 3 dạng), KHÔNG đổi DB; dòng không nhận ra vẫn hiện nguyên văn. Từ vựng: MỘT khung cho cả nhóm, bỏ trùng, thẻ kiểu ảnh mẫu, nút Lưu từng từ + Lưu tất cả vào Sổ từ. Bản dịch: khối thu gọn, bản dịch bài đọc chỉ một lần mỗi nhóm. Màn Luyện tập/Câu sai giãn full chiều ngang.
- **User 2026-12-24 — công cụ vẽ cho GV trên màn Luyện tập:** perfect-freehand (MIT) + lớp SVG tự viết phủ lên khung đề (bút, dạ quang, chữ, khung, mũi tên, tẩy, màu, hoàn tác/làm lại, xoá hết); chỉ hiện khi trình duyệt đang có phiên đăng nhập GV (công cụ thuần client, không mở đường đọc dữ liệu mới); KHÔNG lưu nét vẽ (xoá khi đổi nhóm/rời trang); tải lười để bundle HS không nặng thêm. tldraw loại vì cần license key từ SDK 4.0.
- **User 2026-12-24 — thanh phát audio gọn kiểu ảnh mẫu:** sóng âm THẬT đọc từ file (RMS; tải khi trình phát gần khung nhìn, một lần mỗi URL; lỗi CORS/mạng → cột phẳng), bấm/kéo trên sóng để tua; MỘT nút tốc độ bấm vòng 1 → 1.25 → 1.5 → 0.75 (nhớ trên máy); BỎ nút lùi 3s (giữ phím Alt+J); BỎ HẲN lặp A-B kèm Alt+A/B/X. Chấp nhận lưu lượng audio ở trang luyện/xem lại gần gấp đôi (B2).

## Phases
| Phase | Effort | Phụ thuộc | Song song | Status |
|---|---|---|---|---|
| [01 Player nghe dùng chung](phase-01-h1-player-nghe-dung-chung.md) | 5h | — | 02, 04 | Done 2026-12-24 (đợt 1) |
| [02 Card ngang + panel + số đề theo tag](phase-02-h2-card-ngang-panel-lich-su.md) | 5h | — | 01, 04 | Done 2026-12-24 (đợt 1) |
| [03 Trang chi tiết đề](phase-03-h3-trang-chi-tiet-de.md) | 6h | 02 | 01, 04 | Done 2026-12-24 (đợt 1) |
| [04 Luyện nghe Theo Part](phase-04-h4-luyen-nghe-theo-part.md) | 6h | — | 01–03 | Done 2026-12-24 (đợt 1) |
| [05 Verify, docs, runbook đợt 1](phase-05-verify-docs-runbook.md) | 3h | 01–04 | — | Done 2026-12-24 (đợt 1); tay Telex/Alt + PR còn |
| [06 Nền ấm, card mới, dialog chọn chế độ](phase-06-nen-am-card-de-dialog-che-do.md) | 8h | 01–05 commit | 07 | Done 2026-12-24 |
| [07 Backend Luyện tập, Câu sai, đếm ghi chú](phase-07-backend-che-do-luyen-tap.md) | 8h | 01–05 commit | 06 | Done 2026-12-24 |
| [08 Màn Luyện tập + trang Câu sai](phase-08-man-luyen-tap-va-cau-sai.md) | 7h | 06, 07 | 09, 10 | Done 2026-12-24 |
| [09 Trang chủ gọn](phase-09-trang-chu-gon.md) | 8h | 07 (backend), 06 (frontend) | 08, 10 | Done 2026-12-24 |
| [10 Panel lịch sử, /history, Ghi chú, verify + docs](phase-10-lich-su-ghi-chu-verify-docs.md) | 7h | 06, 07; verify/docs sau 08+09 | 08, 09 | Done 2026-12-24; tay Telex/Alt + thiết bị thật còn |

## Dependencies + sở hữu file (đợt 2)
- `06 ∥ 07`: 06 chỉ `src/**` + `scripts/verify-exam-activity.ts`; 07 chỉ `supabase/**` + script e2e/RLS. Hợp đồng chung
  (`studySessions`, `practice-study`, `wrong`, `exam-counts`) chốt trong phase 07; 06 parse `studySessions` mặc định `[]`.
- `08 ∥ 09 ∥ 10` sau 06+07: `app.tsx`, `student-breadcrumbs.ts`, `verify-breadcrumbs.ts`, `verify-action-contract.ts`,
  `study-mode-tab.tsx`, `practice-exam-api.ts` → 08. `student-home/**`, `vocab/review-action.ts`, `src/features/home/**`,
  `routes/student-home.tsx`, migration `…130000` → 09. `practice-hub-view.tsx`, history/panel, `src/features/vocab/**`,
  `routes/vocab.tsx`, `package.json`, `docs/deployment.md`, `CLAUDE.md` → 10. `schema-invariants.sql`/`verify-rls.ts`: 07
  rồi 09 (tuần tự). File 06 tạo mà 08/09/10 sửa: chỉ sau khi 06 merge.
- Link Luyện tập/Tiếp tục/Câu sai của 06 trỏ route của 08 → test tay luồng Luyện tập SAU khi 08 merge (cùng PR, không deploy lẻ).
- Migration: `20261224120000_study_mode` (07), `20261224130000_student_home_progress` (09). Local: `npx supabase migration up
  --include-all`, KHÔNG `db:reset`. Deploy: `db push` → function (18, thêm `practice-study`) → frontend (runbook ở 10).

## Test matrix (đợt 2)
| Tầng | Chứng minh | Lệnh (wire ở 10) |
|---|---|---|
| Unit offline | ô hoạt động/pill/Tiếp tục; logic nhóm study; mục tiêu/nhắc/đề gợi ý; feed lịch sử + 3 số | `verify:exam-activity`, `verify:study-session-logic`, `verify:home-goals`, `verify:history-feed` |
| SQL | chấm/tái dùng/reset/snapshot phiên, câu sai mới nhất thắng, đếm ghi chú; ranh giới ngày VN + streak | `test:study-mode`, `test:student-home-progress` (+`:remote`) |
| E2E function | payload start sạch, đáp án chỉ nhóm đã kiểm, 403/400, đề ẩn, studentId body bị bỏ qua, không ghi practice_* | `verify:practice-study`, `verify:wrong-questions`, mở rộng `verify:practice-history`, `verify:vocab-fn`, `verify:vocab-review-fn`, `verify:delete-exam` |
| Guard | không TanStack, breadcrumb, action contract, RLS deny-all | `verify:student-bundle`, `verify:breadcrumbs`, `verify:action-contract`, `verify:rls`, `test:schema` |
| Tay | 375/1024/1440, dark, Telex+Alt ở study, F5 giữa phiên | checklist phase 10 |

## Acceptance criteria đợt 2 (gộp vào study-context.json)
1. Nền light `#fbfaf9`, card trắng viền ấm, dark mode không đổi.
2. Card: pill Chưa làm/Đang làm/Đã xong; ô xám theo G1 (hoạt động mới nhất 2 chế độ); Tiếp tục chỉ khi phiên Luyện tập mới nhất còn câu; hàng link Lịch sử (n)/Câu sai/Ghi chú (n); không request N+1.
3. Dialog "Chọn chế độ": Thi thử → tab Luyện thi (full → `/do`, theo Part → `/setup?parts=`, full disabled kèm lý do khi thiếu Nghe/Đọc); Luyện tập → tab Luyện tập có "x/y câu đã làm" mỗi Part + Làm lại từ đầu. Trang đề dùng cùng dialog; `/dictation` card một nút.
4. Luyện tập: phản hồi sau câu (nhóm 1 câu) / sau Kiểm tra (nhóm nhiều câu) với đáp án, giải thích, transcript; player tự do, không đồng hồ; lần sau chỉ còn câu chưa làm; chấm ở server.
5. Payload `practice-study start` không có `correct_answer/explanation/transcript`; `check` chỉ trả của nhóm vừa kiểm; studentId chỉ từ token; đề ẩn chặn mọi action (test e2e).
6. Luyện tập không ghi `practice_attempts/answers`: không vào H3 % theo Part, "Điểm cao nhất", trang GV.
7. Câu sai = lần trả lời gần nhất sai qua cả 2 chế độ; trả lời đúng sau → biến mất; câu bỏ trống không tính.
8. Panel "Lịch sử luyện đề": thu gọn nhớ qua F5, 3 ô số, lọc 3 chế độ, nhóm theo ngày, Tiếp tục; ẩn dưới `lg`. `/history` có phiên Luyện tập + lọc.
9. Ghi chú (n) = số thẻ sổ từ của đề, `/vocab?exam=` lọc đúng; function `vocab` là cổng đọc duy nhất.
10. Trang chủ còn 5 khối (banner + chuỗi ngày + 1 CTA, Vào luyện nhanh 6 ô, Tiến độ học tập 4 kỳ + 4 mục tiêu cố định + nhắc, Tiếp tục học 2 card, kệ đề); đã xoá 5 khối cũ; không XP/linh vật.
11. Số theo kỳ + chuỗi ngày đúng ranh giới `Asia/Saigon` (test SQL ghim giờ); không lọc `is_disabled`.
12. Không TanStack ở route học viên; `verify:offline` + `verify:all` xanh; runbook (18 function, `db push` trước) + CLAUDE.md (§2 #8, §4, §7, §8) cập nhật.

## NOT in scope
Màn `/do`, player GV · "Mix ngẫu nhiên", xếp hạng, độ khó, % gộp cả lớp · header "Kho đề thi N đề", lọc "Tất cả trạng
thái", "Hồ sơ năng lực" · chế độ "chỉ luyện câu sai", trang chi tiết phiên Luyện tập · mục tiêu điểm + ngày thi (K6),
"Đặt lịch học", Ngữ pháp/Nói/Viết/Cộng đồng, đề chẩn đoán, XP, linh vật · mục tiêu ngày tuỳ chỉnh (bảng).
