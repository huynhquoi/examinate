# Spike S3 local — kết quả (phase 01, 2026-12-15)

Chỉ local (quyết định 2026-12-15: máy dev không có env remote; B2 thử ở runbook phase 06 qua `verify:media-private:remote`).
Script spike ở scratchpad, không commit. Function tạm `spike-s3-tmp` đã xoá. Object thử `spike/*` đã xoá, bucket local về đúng 70 object.

## Môi trường
- `supabase/config.toml`: `[storage.s3_protocol] enabled = true`. Restart `db:stop` + `db:start` (không reset): 4 đề / 2 học viên / 70 object giữ nguyên.
- `aws4fetch` **1.0.20** (devDependency; Deno ghim `npm:aws4fetch@1.0.20` — chạy được trên edge runtime 1.74.2 / Deno 2.1.4).
- Tên biến trong `npx supabase status -o env`: `STORAGE_S3_URL`, `S3_PROTOCOL_ACCESS_KEY_ID`, `S3_PROTOCOL_ACCESS_KEY_SECRET`, `S3_PROTOCOL_REGION` (= `local`).

## Từ host (Node, `127.0.0.1:55321/storage/v1/s3`) — 13/13 PASS
| Thao tác | Kết quả |
|---|---|
| Presign PUT ký Content-Type `audio/mpeg`, upload đúng type | 200 |
| Cùng URL, upload `image/png` | 403 |
| GET không ký | 403 |
| GET presigned + `Range: bytes=0-99` | 206, 100 byte, `content-type: audio/mpeg` |
| HEAD (ký header) | 200, Content-Type + length đúng |
| ListObjectsV2 `prefix=spike/` | 200, thấy key, `IsTruncated=false` |
| DELETE từng object | 204; HEAD sau đó 404 |
| Key có dấu cách (`encodeURIComponent` từng đoạn) | chạy đúng mọi thao tác |
| CORS preflight từ `Origin: http://localhost:5173` | 200, `ACAO=*`, `ACAH=content-type` (Kong local mở `*`) |
| PUT thật kèm Origin | 200, có `ACAO` |

## Từ trong container edge runtime (Deno)
| Endpoint nội bộ | LIST | PUT | DELETE |
|---|---|---|---|
| `http://host.docker.internal:55321/storage/v1/s3` | 200 | 200 | 204 |
| `http://kong:8000/storage/v1/s3` | 403 | 403 | 403 (sai chữ ký) |

→ **`MEDIA_S3_INTERNAL_ENDPOINT` local = `http://host.docker.internal:55321/storage/v1/s3`** (OrbStack).

URL do Deno ký trong container theo host `127.0.0.1:55321`, gọi từ host: PUT đúng type 200, sai type 403, GET Range 206. Ký thuần HMAC, không gọi mạng — đúng giả định của plan.

## Gotcha phải sửa trong code (đã ghi vào phase 02)
- **`aws4fetch` mặc định KHÔNG ký `content-type`** (nằm trong `UNSIGNABLE_HEADERS`). Presign PUT phải truyền `{ aws: { signQuery: true, allHeaders: true } }`. Thiếu `allHeaders` → `X-Amz-SignedHeaders=host`, upload sai loại file vẫn 200 (đã tái hiện). Bản phác phase 02 cũ thiếu cờ này.
- `X-Amz-Expires` mặc định của aws4fetch là 86400 — luôn set tường minh (GET 10800, PUT 7200).
- Edge runtime do `supabase start` dựng không nhận function mới thêm sau khi start; dev function cần `npx supabase functions serve` (đang chạy nền từ repo này).

## Không dùng MinIO
S3 local của Supabase chạy đủ, không cần phương án dự phòng.

## Câu hỏi còn mở (trả lời ở máy cá nhân, runbook phase 06)
- Key giới hạn bucket B2 có PutBucketCors được không (`media:cors --remote`).
- B2 có hành xử khác S3 local ở PUT ký Content-Type / Range / 403 không ký không (`verify:media-private:remote`).
