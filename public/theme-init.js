// CSP-safe theme init — chạy TRƯỚC first paint, đứng TRƯỚC module script /src/main.tsx
// trong <head> (index.html). File classic THUẦN (không `type="module"`, không
// `defer`/`async`) nên trình duyệt CHẶN render cho tới khi chạy xong — không nháy màu.
//
// `script-src 'self'` (vite.config.ts cspPlugin) chặn MỌI inline script ở build. File
// này nằm trong public/ → cùng origin → qua CSP mà không cần `unsafe-inline`/hash.
//
// File này KHÔNG qua bundler nên KHÔNG import được hằng số TypeScript. Key
// `examinate:theme` và luật route (`/t/`, `/j/` luôn sáng) PHẢI khớp NGUYÊN VĂN với
// `src/lib/theme/theme-preference-store.ts` — guard
// `scripts/verify-dark-mode-isolation.ts` (phép kiểm c) kiểm cả hai file chứa cùng
// chuỗi. Sửa luật ở một trong hai nơi mà quên nơi kia → guard đỏ.
;(function () {
  try {
    var STORAGE_KEY = 'examinate:theme'
    var pathname = window.location.pathname
    var isExamRoute = pathname.indexOf('/t/') === 0 || pathname.indexOf('/j/') === 0

    if (isExamRoute) {
      document.documentElement.style.colorScheme = 'light'
      return
    }

    var stored = null
    try {
      stored = window.localStorage.getItem(STORAGE_KEY)
    } catch (e) {
      stored = null
    }

    var prefersDark = false
    try {
      prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    } catch (e) {
      prefersDark = false
    }

    var isDark = stored === 'dark' || (stored !== 'light' && prefersDark)

    if (isDark) {
      document.documentElement.classList.add('dark')
      document.documentElement.style.colorScheme = 'dark'
    } else {
      document.documentElement.style.colorScheme = 'light'
    }
  } catch (e) {
    // Bất kỳ lỗi nào ở trên cũng không được chặn app tải — mặc định sáng, im lặng.
  }
})()
