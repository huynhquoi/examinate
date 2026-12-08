import { Menu } from "lucide-react";
import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { buttonVariants } from "@/components/ui/button";
import { SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { AppShellBreadcrumb } from "./app-shell-breadcrumb";
import { useBreadcrumbLabelValue } from "./breadcrumb-label-context";
import {
  resolveBreadcrumbs,
  type BreadcrumbRoute,
} from "./resolve-breadcrumbs";

type Props = {
  breadcrumbRoutes: readonly BreadcrumbRoute[];
  account: ReactNode;
};

export function AppShellHeader({ breadcrumbRoutes, account }: Props) {
  const location = useLocation();
  const dynamicLabel = useBreadcrumbLabelValue();
  const crumbs = resolveBreadcrumbs(
    location.pathname,
    breadcrumbRoutes,
    dynamicLabel,
  );

  // ui/button has no forwardRef, so SheetTrigger uses buttonVariants instead of asChild.
  return (
    <header className="shrink-0">
      <div className="relative z-10 flex items-center justify-between gap-2 p-4 bg-header rounded-b-2xl shadow-sm">
        <div className="flex shrink-0 items-center gap-2">
          <SheetTrigger
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "sm:hidden",
            )}
            aria-label="Mở menu điều hướng"
          >
            <Menu className="size-5" />
          </SheetTrigger>
          <img
            src="/logo-header.png"
            alt="Lyn TOEIC"
            width={352}
            height={96}
            className="h-8 w-auto"
          />
        </div>
        <div className="min-w-0">{account}</div>
      </div>

      <div className="min-h-7 px-4 py-1">
        {crumbs && crumbs.length > 0 && <AppShellBreadcrumb crumbs={crumbs} />}
      </div>
    </header>
  );
}
