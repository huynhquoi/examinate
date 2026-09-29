/**
 * Breadcrumb = bảng cấu hình TĨNH khớp bằng `matchPath` — app dùng data router
 * (`createBrowserRouter` với một route splat `*` DUY NHẤT trỏ vào `AppRoot`, xem
 * `src/app.tsx`) bọc `<Routes>` con cháu, nên `useMatches()`/route `handle` vẫn KHÔNG
 * dùng được: route THẬT (`/practice/:examId/do`, `/dictation/:examId/:groupId`, …)
 * sống trong `<Routes>` bên trong, không phải trong cây route của
 * `createBrowserRouter` — cây đó chỉ có đúng một route (`*`). Hàm thuần, không phụ
 * thuộc React — test được trực tiếp bằng `scripts/verify-breadcrumbs.ts`.
 *
 * `crumbs: []` trong bảng cấu hình (vd trang làm bài) là CHỦ Ý — nghĩa là "route này
 * KHÔNG có thanh breadcrumb", khác hẳn path không khớp route nào (trả `null` — có thể
 * là quên cấu hình). `AppShellHeader` chỉ render dòng breadcrumb khi mảng có ≥1 phần
 * tử.
 *
 * Bảng route thật nằm ở `src/routes/teacher/teacher-breadcrumbs.ts` và
 * `src/routes/student-breadcrumbs.ts` (đúng bảng route → breadcrumb ở phase-03.md).
 */
import { matchPath } from 'react-router-dom'

export type BreadcrumbSegment =
  /** Đoạn tĩnh. `to` có mặt → render Link (trừ khi là đoạn CUỐI — luôn là text). */
  | { kind: 'static'; label: string; to?: string }
  /** Đoạn động (vd tên đề) — LUÔN là text, không link (phase-03.md: "crumb động là
   * text, không link"), lấy giá trị từ `useBreadcrumbLabel` lúc render. */
  | { kind: 'dynamic' }

export type BreadcrumbRoute = {
  /** Pattern khớp `react-router-dom` (vd `/teacher/exams/:examId/edit`). */
  pattern: string
  crumbs: readonly BreadcrumbSegment[]
}

export type Crumb = { label: string; to?: string }

/** Nhãn động chưa có (đang tải) → "…" (phase-03.md, cuối mục Breadcrumb). */
const DYNAMIC_PLACEHOLDER = '…'

/**
 * Khớp `pathname` với route đầu tiên trong `routes` có pattern trùng (exact match,
 * `end: true`). Không route nào khớp → `null` (trang ngoài shell, hoặc cấu hình thiếu).
 */
export function resolveBreadcrumbs(
  pathname: string,
  routes: readonly BreadcrumbRoute[],
  dynamicLabel: string | null,
): Crumb[] | null {
  const route = routes.find((r) => matchPath({ path: r.pattern, end: true }, pathname) !== null)
  if (!route) return null

  return route.crumbs.map((segment) =>
    segment.kind === 'static'
      ? { label: segment.label, to: segment.to }
      : { label: dynamicLabel ?? DYNAMIC_PLACEHOLDER },
  )
}
