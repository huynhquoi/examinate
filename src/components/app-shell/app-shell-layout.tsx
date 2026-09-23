/**
 * Layout PRESENTATIONAL THUẦN dùng chung cho `TeacherShell`/`PracticeShell` (phase 03).
 *
 * KHÔNG import `features/teacher/*` hay `@tanstack/*` — `practice-shell.tsx` import
 * TĨNH từ `main.tsx`, nên bất kỳ import nào ở đây kéo theo TanStack là rò vào bundle
 * học sinh (`verify:student-bundle` canh việc này). Khối tài khoản GV/HS do CALLER
 * truyền vào qua prop `account`, layout không biết bên trong đó có gì.
 *
 * Cuộn trong `main` (root `h-dvh flex-col overflow-hidden`, thân `flex min-h-0
 * flex-1`, `main overflow-y-auto`) — sidebar tự cao = 100vh − header nhờ
 * `align-items: stretch` mặc định của flex, không cần hằng số chiều cao header
 * (phase-03.md, Key Insight #2).
 *
 * `main` PHẢI `relative`: phần tử `absolute` bên trong (vd. radio `sr-only` ở
 * `question-edit-card.tsx`) không có tổ tiên định vị thì neo vào viewport, thoát khỏi
 * `overflow-y-auto` của `main` và kéo dài document → body cuộn thừa ngoài 100vh,
 * `scrollIntoView` đẩy cả khung lên. `relative` giữ chúng trong vùng cuộn của `main`.
 */
import { useState, type ReactNode } from 'react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { AppShellHeader } from './app-shell-header'
import { AppShellNav, type AppShellNavItem } from './app-shell-nav'
import { BreadcrumbLabelProvider } from './breadcrumb-label-context'
import type { BreadcrumbRoute } from './resolve-breadcrumbs'

type Props = {
  nav: readonly AppShellNavItem[]
  breadcrumbRoutes: readonly BreadcrumbRoute[]
  account: ReactNode
  children: ReactNode
}

export function AppShellLayout({ nav, breadcrumbRoutes, account, children }: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  return (
    <BreadcrumbLabelProvider>
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <div className="flex h-dvh flex-col overflow-hidden">
          <AppShellHeader breadcrumbRoutes={breadcrumbRoutes} />

          <div className="flex min-h-0 flex-1">
            <aside className="hidden w-[220px] shrink-0 flex-col justify-between border-r border-border sm:flex">
              <AppShellNav items={nav} />
              <div className="border-t border-border p-2 pt-4">{account}</div>
            </aside>

            <SheetContent>
              <SheetTitle>Menu điều hướng</SheetTitle>
              <div className="flex h-full flex-col justify-between">
                <AppShellNav items={nav} onNavigate={() => setDrawerOpen(false)} />
                <div className="border-t border-border p-2 pt-4">{account}</div>
              </div>
            </SheetContent>

            <main className="relative flex min-w-0 flex-[1_0_0] flex-col items-start gap-10 self-stretch overflow-y-auto p-6">
              {children}
            </main>
          </div>
        </div>
      </Sheet>
    </BreadcrumbLabelProvider>
  )
}
