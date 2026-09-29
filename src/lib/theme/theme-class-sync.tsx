/**
 * Áp class `.dark` + `color-scheme` lên `<html>` mỗi khi theme preference đổi — phần
 * bổ sung cho `public/theme-init.js` (chỉ chạy MỘT LẦN lúc tải trang, trước React
 * mount). File này lo phần `theme-init.js` không lo được: học sinh bật dark ở
 * `/practice` rồi bấm vào lịch sử (điều hướng SPA, `react-router` không reload trang).
 *
 * Mount trong cây route (`RouterProvider`), NGOÀI `<Routes>` (xem `src/app.tsx`) — không phụ thuộc
 * route hiện tại (không còn màn nào cần "luôn sáng" cưỡng chế theo route — đường thi
 * cũ có yêu cầu đó, đã gỡ), chỉ cần theme preference.
 *
 * Render `null` — component này không có UI, chỉ là effect.
 */
import { useEffect } from 'react'
import { useThemeMode } from './theme-preference-store'

export function ThemeClassSync(): null {
  const mode = useThemeMode()

  useEffect(() => {
    const root = document.documentElement
    const dark = mode === 'dark'
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
  }, [mode])

  return null
}
