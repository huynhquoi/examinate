import { Fragment, type ComponentType } from "react";
import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

export type AppShellNavItem = {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  startsGroup?: boolean;
  group?: string;
  end?: boolean;
};

type Props = {
  items: readonly AppShellNavItem[];
  onNavigate?: () => void;
  collapsed?: boolean;
};

export function AppShellNav({ items, onNavigate, collapsed = false }: Props) {
  return (
    <nav className="flex flex-col gap-1">
      {items.map((item, i) => (
        <Fragment key={item.to}>
          {item.group !== undefined && item.group !== items[i - 1]?.group && (
            <NavGroupHeading label={item.group} collapsed={collapsed} />
          )}
          <NavLink
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                "flex w-full items-center gap-2 border-l-[3px] p-4 text-sm font-bold whitespace-nowrap transition-colors",
                item.startsGroup && "mt-3",
                isActive
                  ? "border-primary bg-primary-soft text-primary-soft-foreground"
                  : "border-transparent text-muted-foreground hover:bg-accent",
              )
            }
          >
            <item.icon className="size-6 shrink-0" />
            <span className={cn(collapsed && "sr-only")}>{item.label}</span>
          </NavLink>
        </Fragment>
      ))}
    </nav>
  );
}

function NavGroupHeading({ label, collapsed }: { label: string; collapsed: boolean }) {
  if (collapsed) return <div aria-hidden className="border-border mx-4 my-2 border-t" />;
  return <p className="text-muted-foreground mt-3 px-4 pb-1 text-xs font-semibold whitespace-nowrap">{label}</p>;
}
