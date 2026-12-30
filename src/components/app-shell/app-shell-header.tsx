import { Menu } from "lucide-react";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function AppShellHeader({ bell, account }: { bell: ReactNode; account: ReactNode }) {
  // ui/button has no forwardRef, so SheetTrigger uses buttonVariants instead of asChild.
  return (
    <header className="shrink-0 print:hidden">
      <div className="relative z-10 flex items-center justify-between gap-2 p-4 bg-header rounded-b-2xl shadow-sm dark:border-b dark:border-border">
        <div className="flex shrink-0 items-center gap-2">
          <SheetTrigger
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "lg:hidden",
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
            className="h-8 w-auto dark:hidden"
          />
          <img
            src="/logo-header-dark.png"
            alt="Lyn TOEIC"
            width={352}
            height={96}
            className="hidden h-8 w-auto dark:block"
          />
        </div>
        <div className="flex min-w-0 items-center gap-2">
          {bell}
          <div className="min-w-0">{account}</div>
        </div>
      </div>
    </header>
  );
}
