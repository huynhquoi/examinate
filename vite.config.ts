import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import ExcelJS from 'exceljs'
import path from 'node:path'
import { buildTemplateWorkbook } from './scripts/lib/exam-import/build-template-workbook.ts'
import { buildVocabBookTemplate } from './scripts/lib/vocab-book/build-vocab-book-template.ts'

const TEMPLATES = [
  { fileName: 'exam-template.xlsx', build: buildTemplateWorkbook },
  { fileName: 'vocab-book-template.xlsx', build: buildVocabBookTemplate },
]

// Templates are built from the same header constants the parsers check (xlsx files are git-ignored).
function excelTemplatesPlugin(): Plugin {
  const render = async ({ build }: (typeof TEMPLATES)[number]): Promise<Buffer> =>
    (await build(ExcelJS.Workbook).xlsx.writeBuffer()) as Buffer

  return {
    name: 'examinate-excel-templates',
    async generateBundle() {
      for (const template of TEMPLATES) {
        this.emitFile({ type: 'asset', fileName: template.fileName, source: await render(template) })
      }
    },
    configureServer(server) {
      for (const template of TEMPLATES) {
        server.middlewares.use(`/${template.fileName}`, (_req, res) => {
          void render(template).then((buf) => {
            res.setHeader(
              'Content-Type',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            )
            res.setHeader('Content-Disposition', `attachment; filename="${template.fileName}"`)
            res.end(buf)
          })
        })
      }
    },
  }
}

function cspPlugin(mode: string): Plugin {
  return {
    name: 'examinate-csp',
    apply: 'build',
    // Build-only: dev HMR needs websockets, which this CSP would block.
    transformIndexHtml() {
      const env = loadEnv(mode, process.cwd(), 'VITE_')
      // The Supabase origin comes from env so the CSP never hardcodes a project URL.
      const originOf = (value: string | undefined) => {
        try {
          return new URL(value ?? '').origin
        } catch {
          return ''
        }
      }
      // Media is served from S3 (Backblaze B2 in production), a different origin from the Supabase API.
      const media = env.VITE_MEDIA_ORIGIN?.trim() ?? ''
      const mediaOrigin = media ? originOf(media) : ''
      // Fail the build: a mistyped origin would ship a CSP that blocks every audio file and image.
      if (media && !/^https?:\/\//.test(mediaOrigin)) {
        throw new Error(`VITE_MEDIA_ORIGIN không hợp lệ: "${media}" (cần dạng https://s3.<region>.backblazeb2.com)`)
      }
      // On Vercel (VERCEL=1) a missing origin is never intended: prod would load fine yet block all media.
      if (!media && process.env.VERCEL) {
        throw new Error('Build trên Vercel thiếu VITE_MEDIA_ORIGIN (Environment Variables → Production).')
      }
      const origins = [originOf(env.VITE_SUPABASE_URL), mediaOrigin].filter(Boolean).join(' ')

      const csp = [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "form-action 'none'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        `img-src 'self' data: blob: ${origins}`.trim(),
        `media-src 'self' blob: ${origins}`.trim(),
        `connect-src 'self' ${origins}`.trim(),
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
  plugins: [react(), tailwindcss(), cspPlugin(mode), excelTemplatesPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // Manifest is required by verify:student-bundle; do not add manualChunks for react-query (leaks teacher code).
    manifest: true,
  },
}))
