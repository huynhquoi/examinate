/**
 * Áp class `.dark` + `color-scheme` lên `<html>` mỗi khi route hoặc theme preference
 * đổi — phần bổ sung cho `public/theme-init.js` (chỉ chạy MỘT LẦN lúc tải trang, trước
 * React mount). File này lo phần `theme-init.js` không lo được: điều hướng SPA
 * (`react-router` không reload trang), ví dụ `/j/:slug` → `/t/:token` hoặc học sinh
 * bật dark ở `/practice` rồi bấm vào lịch sử.
 *
 * Mount trong `BrowserRouter`, NGOÀI `<Routes>` (xem `src/app.tsx`) — cần `useLocation`
 * nên phải nằm trong Router, nhưng đứng NGOÀI khối `/t/:token` để không đụng route đó.
 *
 * Render `null` — component này không có UI, chỉ là effect.
 */
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { isExamRoute, useThemeMode } from './theme-preference-store'

export function ThemeClassSync(): null {
  const location = useLocation()
  const mode = useThemeMode()

  useEffect(() => {
    const root = document.documentElement
    const dark = !isExamRoute(location.pathname) && mode === 'dark'
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
  }, [location.pathname, mode])

  return null
}
