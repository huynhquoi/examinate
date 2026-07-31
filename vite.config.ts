import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // `verify:student-bundle` đọc dist/.vite/manifest.json để phân biệt import
    // TĨNH (tải ngay ở mọi route) với import ĐỘNG (chỉ tải khi vào /teacher).
    // Không có manifest thì chỉ còn cách regex vào output đã minify — không đáng
    // tin cho một phép kiểm bảo mật.
    manifest: true,

    // ─── ĐỪNG THÊM LẠI `manualChunks` CHO @tanstack/react-query ──────────────
    //
    // Bản trước có:
    //   manualChunks(id) { if (id.includes('@tanstack/react-query')) return 'teacher-vendor' }
    //
    // với ý định giữ TanStack Query khỏi bundle trang thi (CLAUDE.md §7). Nó làm
    // ĐÚNG NGƯỢC LẠI. Đo trên build thật, manifest ghi:
    //
    //   index.html -> assets/index-*.js | static: ['_teacher-vendor-*.js']
    //
    // Tức là chunk entry — chunk mà MỌI route tải, kể cả `/t/:token` — import
    // TĨNH cái chunk 43 kB chỉ gồm TanStack. Học sinh tải hộ 43 kB code trang GV.
    //
    // Lý do: tách thủ công một thư viện ra chunk riêng thì Rollup phải neo chunk
    // đó vào đâu đó trong đồ thị; nó neo vào entry, và `React.lazy` ở
    // `src/app.tsx` không cứu được nữa.
    //
    // Bỏ `manualChunks` đi thì Rollup tự đặt TanStack vào chunk `teacher-app` —
    // chunk chỉ đến được qua import ĐỘNG. Entry nhỏ hơn 36 kB và sạch marker.
    // `React.lazy` MỘT MÌNH là đủ; thêm manualChunks vào là phá nó.
  },
})
