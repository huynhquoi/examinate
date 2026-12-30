// Shared by student and teacher shells: never import features/teacher or @tanstack here (student bundle).
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { AppShellBreadcrumb } from "./app-shell-breadcrumb";
import { AppShellFooter } from "./app-shell-footer";
import { AppShellHeader } from "./app-shell-header";
import { AppShellNav, type AppShellNavItem } from "./app-shell-nav";
import { BreadcrumbLabelProvider } from "./breadcrumb-label-context";
import { useSidebarCollapsed } from "./use-sidebar-collapsed";
import type { BreadcrumbRoute } from "./resolve-breadcrumbs";

type Props = {
  nav: readonly AppShellNavItem[];
  breadcrumbRoutes: readonly BreadcrumbRoute[];
  bell: ReactNode;
  account: ReactNode;
  children: ReactNode;
};

export function AppShellLayout({
  nav,
  breadcrumbRoutes,
  bell,
  account,
  children,
}: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const sidebar = useSidebarCollapsed();
  const toggleLabel = sidebar.collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên";

  // <main> stays `relative` so absolutely positioned descendants stay inside its scroll area.
  return (
    <BreadcrumbLabelProvider>
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <div className="flex h-dvh flex-col overflow-hidden print:block print:h-auto print:overflow-visible">
          <AppShellHeader bell={bell} account={account} />

          <div className="flex min-h-0 flex-1 pt-3 print:block print:pt-0">
            <div className="relative hidden shrink-0 lg:flex print:hidden">
              <aside
                className={cn(
                  "flex flex-col overflow-x-hidden overflow-y-auto rounded-e-2xl bg-header shadow-sm dark:border-e dark:border-border transition-[width] duration-200",
                  sidebar.collapsed ? "w-16" : "w-60",
                )}
              >
                <AppShellNav items={nav} collapsed={sidebar.collapsed} />
              </aside>
              <button
                type="button"
                onClick={sidebar.toggle}
                aria-label={toggleLabel}
                aria-expanded={!sidebar.collapsed}
                title={toggleLabel}
                className="absolute -right-5 bottom-20 z-20 flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-colors hover:bg-primary/90"
              >
                {sidebar.collapsed ? (
                  <PanelLeftOpen className="size-5" />
                ) : (
                  <PanelLeftClose className="size-5" />
                )}
              </button>
            </div>

            <SheetContent className="rounded-e-2xl border-r-0 bg-header shadow-sm">
              <SheetTitle>Menu điều hướng</SheetTitle>
              <AppShellNav
                items={nav}
                onNavigate={() => setDrawerOpen(false)}
              />
            </SheetContent>

            <main className="relative flex min-w-0 flex-[1_0_0] flex-col items-start self-stretch overflow-y-auto px-6 print:block print:overflow-visible print:px-0">
              <AppShellBreadcrumb routes={breadcrumbRoutes} />
              <div className="flex w-full flex-1 flex-col items-start gap-10 pb-10 print:block print:pb-0">
                {children}
              </div>
              <AppShellFooter />
            </main>
          </div>
        </div>
      </Sheet>
    </BreadcrumbLabelProvider>
  );
}
