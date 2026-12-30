import { cn } from "@/lib/utils";

interface SidebarProps extends React.HTMLAttributes<HTMLElement> {
  collapsed?: boolean;
}

export function Sidebar({ className, collapsed, ...props }: SidebarProps) {
  return (
    <aside
      data-collapsed={collapsed}
      className={cn(
        "flex h-dvh w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]",
        collapsed && "w-16",
        className
      )}
      {...props}
    />
  );
}

export function SidebarNav({ children, className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <nav aria-label="Primary" className={cn("flex flex-col gap-0.5 p-2", className)} {...props}>
      {children}
    </nav>
  );
}

export function SidebarItem({ active, children, ...props }: { active?: boolean } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]",
        active && "bg-[var(--surface-active)] font-medium text-[var(--text-primary)]"
      )}
      {...props}
    >
      {children}
    </a>
  );
}
