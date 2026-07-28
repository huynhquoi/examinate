-- Cấu hình bucket `exam-media` — CLAUDE.md NEVER #5.
--
-- Vì sao là migration chứ không phải bấm Dashboard:
--   `[storage.buckets.*]` trong config.toml CHỈ áp cho local stack. Trên remote,
--   bucket tạo tay qua Dashboard mặc định không giới hạn MIME type lẫn kích thước
--   → drift giữa hai môi trường. Migration làm cả hai giống nhau và tái lập được
--   trên project mới.
--
-- `public = false` là điều kiện sống còn: bucket public = audio và ảnh đề lộ
-- vĩnh viễn ra internet. Truy cập duy nhất qua signed URL do Edge Function sinh.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exam-media',
  'exam-media',
  false,
  52428800, -- 50 MiB. Audio mono 64kbps ≈ 5 MB/part, ảnh Part 1/7 vài trăm KB.
  array[
    'audio/mpeg',
    'audio/mp4',
    'audio/aac',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
on conflict (id) do update set
  -- Siết lại nếu bucket đã tồn tại với cấu hình lỏng hơn.
  public             = false,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
