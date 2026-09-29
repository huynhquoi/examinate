/**
 * Header 2 dòng: dòng 1 = trigger drawer (mobile) + brand, dòng 2 = breadcrumb.
 *
 * GOTCHA (CLAUDE.md/phase-03.md): `ui/button.tsx` không `forwardRef` — trigger dùng
 * `buttonVariants()` thẳng lên `SheetTrigger`, KHÔNG bọc `<SheetTrigger asChild>
 * <Button/></SheetTrigger>`.
 */
import { Menu } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { buttonVariants } from '@/components/ui/button'
import { SheetTrigger } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { AppShellBreadcrumb } from './app-shell-breadcrumb'
import { useBreadcrumbLabelValue } from './breadcrumb-label-context'
import { resolveBreadcrumbs, type BreadcrumbRoute } from './resolve-breadcrumbs'

type Props = {
  breadcrumbRoutes: readonly BreadcrumbRoute[]
}

export function AppShellHeader({ breadcrumbRoutes }: Props) {
  const location = useLocation()
  const dynamicLabel = useBreadcrumbLabelValue()
  const crumbs = resolveBreadcrumbs(location.pathname, breadcrumbRoutes, dynamicLabel)

  return (
    <header className="shrink-0 border-b border-border bg-background">
      <div className="flex items-center justify-between gap-2 px-4 py-1">
        <div className="flex items-center gap-2">
          <SheetTrigger
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'sm:hidden')}
            aria-label="Mở menu điều hướng"
          >
            <Menu className="size-5" />
          </SheetTrigger>
          {/* `logo-header.png` = bản cắt viền + thu nhỏ của `public/logo.png` (2172px, 300KB).
              Nền trong suốt ở cả hai mode (chủ dự án chốt, kể cả dark). */}
          <img
            src="/logo-header.png"
            alt="Lyn TOEIC"
            width={352}
            height={96}
            className="h-8 w-auto"
          />
        </div>
      </div>

      {crumbs && crumbs.length > 0 && (
        <div className="px-4 py-3">
          <AppShellBreadcrumb crumbs={crumbs} />
        </div>
      )}
    </header>
  )
}
