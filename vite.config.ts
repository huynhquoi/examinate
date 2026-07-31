import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import ExcelJS from 'exceljs'
import path from 'node:path'
import { buildTemplateWorkbook } from './scripts/lib/exam-import/build-template-workbook.ts'

const TEMPLATE_FILE = 'exam-template.xlsx'

/**
 * File Excel mẫu, SINH LÚC BUILD, phát ra như file tĩnh ở `/exam-template.xlsx`.
 *
 * ─── VÌ SAO KHÔNG ĐẶT SẴN TRONG `public/` ───────────────────────────────────
 *
 * `.gitignore` chặn `*.xlsx` (CLAUDE.md §9, NEVER #6 — để không có đường nào nội dung
 * đề lọt vào git history). File trong `public/` mà không được commit thì Vercel deploy
 * lên là 404. Bỏ ngoại lệ cho đúng một đường dẫn thì rule "không .xlsx trong git" mất
 * cái làm nó hữu dụng: nó không còn ngoại lệ nào để phải nhớ.
 *
 * Thêm nữa, một binary commit vào repo sẽ ÂM THẦM lệch khỏi `GROUPS_HEADER` /
 * `QUESTIONS_HEADER` — và không ai review được diff của file .xlsx. Sinh từ chính hằng
 * số mà `parse-workbook.ts` dùng để KIỂM header thì nó không thể lệch.
 *
 * ─── VÌ SAO KHÔNG QUA EDGE FUNCTION ────────────────────────────────────────
 *
 * File tĩnh thì tải về không cần auth, không tốn một lần gọi function, và không có gì
 * để lỗi. Nội dung là header + 4 dòng mẫu bịa — không có nội dung đề thật, nên việc nó
 * public không đụng tới điều gì (§12: thứ phải đóng là bucket media và repo).
 *
 * `configureServer` để `npm run dev` phát cùng file đó — bằng không nút tải chỉ chạy ở
 * production, tức là lỗi chỉ lộ sau khi deploy.
 */
function examTemplatePlugin(): Plugin {
  const render = async (): Promise<Buffer> => {
    const wb = buildTemplateWorkbook(ExcelJS.Workbook)
    return (await wb.xlsx.writeBuffer()) as Buffer
  }

  return {
    name: 'examinate-exam-template',
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: TEMPLATE_FILE, source: await render() })
    },
    configureServer(server) {
      server.middlewares.use(`/${TEMPLATE_FILE}`, (_req, res) => {
        void render().then((buf) => {
          res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          )
          res.setHeader('Content-Disposition', `attachment; filename="${TEMPLATE_FILE}"`)
          res.end(buf)
        })
      })
    },
  }
}

/**
 * Content-Security-Policy, chèn vào `index.html` CHỈ KHI BUILD.
 *
 * ─── VÌ SAO CÓ ──────────────────────────────────────────────────────────────
 *
 * Không phải để chặn học sinh — NEVER #10 nói rõ đừng đánh nhau với DevTools. Nó
 * chặn hướng ngược lại: một script lạ (extension chèn vào trang, dependency bị
 * chiếm) đọc `localStorage` rồi POST đáp án ra ngoài. `connect-src` khoá đúng
 * đường đó lại.
 *
 * ─── VÌ SAO CHỈ KHI BUILD, VÀ VÌ SAO KHÔNG PHẢI `vercel.json` ───────────────
 *
 * Dev server của Vite cần WebSocket cho HMR; một CSP tĩnh trong `index.html` sẽ
 * chặn nó và làm dev khó chịu mỗi ngày để đổi lấy một thứ chỉ có ý nghĩa ở
 * production. Nên chỉ chèn ở `apply: 'build'`.
 *
 * Chèn bằng `<meta>` thay vì header ở `vercel.json`: origin Supabase KHÁC nhau giữa
 * local và remote, và nó đã nằm trong `.env`/`.env.remote`. Đọc từ đó thì CSP tự
 * đúng theo mode, không phải một hằng số thứ hai phải nhớ sửa. Đánh đổi: `<meta>`
 * không đặt được `frame-ancestors` — mất mát bằng không ở đây vì app không có gì
 * để nhúng và mọi route đều cần token hoặc auth.
 */
function cspPlugin(mode: string): Plugin {
  return {
    name: 'examinate-csp',
    apply: 'build',
    transformIndexHtml() {
      const env = loadEnv(mode, process.cwd(), 'VITE_')
      // Origin của Supabase, không phải URL đầy đủ. Sai/thiếu thì để rỗng — CSP
      // vẫn hợp lệ, chỉ là app sẽ lỗi ngay ở request đầu tiên, ồn ào và dễ thấy.
      let api = ''
      try {
        api = new URL(env.VITE_SUPABASE_URL ?? '').origin
      } catch {
        api = ''
      }

      const csp = [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "form-action 'none'",
        "script-src 'self'",
        // Tailwind build ra file CSS, nhưng React vẫn set style inline ở vài chỗ.
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        `img-src 'self' data: blob: ${api}`.trim(),
        `media-src 'self' blob: ${api}`.trim(),
        `connect-src 'self' ${api}`.trim(),
      ].join('; ')

      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
          injectTo: 'head-prepend',
        },
      ]
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), cspPlugin(mode), examTemplatePlugin()],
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
}))
