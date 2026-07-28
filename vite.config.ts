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
    // Tách bundle trang GV khỏi trang thi. TanStack Query chỉ sống trong
    // subtree /teacher (CLAUDE.md §7) nên nó không được vào bundle trang thi.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@tanstack/react-query')) return 'teacher-vendor'
        },
      },
    },
  },
})
