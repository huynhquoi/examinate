# Brainstorm: lưu media cho 70 đề (Supabase Free vs R2 vs B2)

Trạng thái: **TẠM DỪNG — chưa chốt hướng.** Người dùng đang xử lý Supabase hiện tại trước.

## Bài toán
- 70 đề, audio Listening gốc 44–50 MB/đề (~128kbps stereo).
- Supabase Free: 1 GB storage, 5 GB egress/tháng, file ≤ 50 MB, pause sau 1 tuần không dùng. Không bao giờ ra hoá đơn.
- App chưa có người dùng → không muốn trả $25/tháng (Pro).

## Số liệu
| Định dạng | Audio/đề | Vừa 1 GB (tính ảnh ~10 MB/đề, ước lượng) |
|---|---|---|
| Gốc 128k stereo | 44–50 MB | ~18 đề |
| Mono 64k (chuẩn §6) | ~22 MB | ~30–33 đề |
| Mono 48k | ~16 MB | ~38–40 đề |

70 đề nén 64k ≈ 1.5 GB → không vừa Free theo cách nào hợp lý.

## Phát hiện trong code
- `npm run cut:audio` (CLI) re-encode mono 64k → ~22 MB/đề.
- Trình cắt web (`slice-mp3.ts`) chỉ lát frame, KHÔNG encode lại → giữ nguyên 50 MB. Muốn nén thì `ffmpeg -i in.mp3 -ac 1 -b:a 64k out.mp3` TRƯỚC khi cắt web. Không nén hai lần.
- Đường đọc gom về một chỗ: `supabase/functions/_shared/signed-urls.ts`.
- Đường ghi/xoá ~8 chỗ: `import-exam`, `edit-exam/upload-media-action`, `edit-exam/save-group-action`, `delete-exam`, CLI `upload-media.ts`, `delete-exam.ts`, `upload-intro-audio.ts`.

## Các hướng
1. **Free + nén 64k, ~30 đề trước** — $0, không sửa code, không rủi ro tiền. Egress luyện tập là giới hạn kế tiếp.
2. **Cloudflare R2** — 10 GB free, egress $0, S3 API. Không có trần chi phí, cần thẻ. Rủi ro thật duy nhất: lộ API key → bị đổ dữ liệu (tiền storage/ops). Chặn bằng: token 1 bucket, billing alert $1, không bật r2.dev/domain/Worker. Key nằm ở Edge Function secrets + `.env` máy GV (CLI).
3. **Backblaze B2** — 10 GB free, egress free ≤ 3× dung lượng lưu, S3 API. Có thể có trần chi tiêu $0 (Caps & Alerts) — CHƯA XÁC NHẬN.
4. Pro $25/tháng — loại vì app chưa có người dùng.

Người dùng đang nghiêng về R2 (kèm 3 chốt chặn). Chuyển sau không đắt hơn làm ngay (không đụng schema, chỉ thêm script chép object).

## Câu hỏi còn mở
- Chốt: Free trước rồi chuyển sau, hay R2 ngay?
- Prod đã có đề/media chưa (cần script chép sang R2 không)?
- Chuyển cả ảnh hay chỉ audio (khuyên: cả hai, một backend)?
- B2 có đặt trần $0 thật không — kiểm lúc đăng ký.
