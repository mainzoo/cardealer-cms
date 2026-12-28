"use client";

import {
  CalendarClock,
  Car,
  LayoutDashboard,
  Settings,
  UserRound,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Link, usePathname } from "@/i18n/navigation";
import { routes } from "@/config/routes";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

interface SidebarNavProps {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}

function SidebarNav({ collapsed, onNavigate }: SidebarNavProps) {
  const pathname = usePathname();
  const tLayout = useTranslations("Admin.layout");
  const tDashboard = useTranslations("Admin.dashboard");
  const tClassifieds = useTranslations("Admin.classifieds");
  const tCustomers = useTranslations("Admin.customers");
  const tReservations = useTranslations("Admin.reservations");
  const tSettings = useTranslations("Admin.settings");

  const navItems = [
    {
      href: routes.admin.dashboard,
      label: tDashboard("title"),
      icon: LayoutDashboard,
    },
    {
      href: routes.admin.classifieds,
      label: tClassifieds("title"),
      icon: Car,
    },
    {
      href: routes.admin.customers,
      label: tCustomers("title"),
      icon: Users,
    },
    {
      href: routes.admin.reservations,
      label: tReservations("title"),
      icon: CalendarClock,
    },
    {
      href: routes.admin.settings,
      label: tSettings("title"),
      icon: Settings,
    },
  ];

  return (
    <nav
      aria-label={tLayout("navigationLabel")}
      className="flex flex-1 flex-col gap-1 px-2 py-4"
    >
      {navItems.map((item) => {
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            title={collapsed ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-admin-focus/50",
              isActive
                ? "bg-admin-nav-active text-admin-nav-active-foreground hover:bg-admin-nav-active/90"
                : "text-muted-foreground hover:bg-admin-hover-soft hover:text-admin-foreground",
              collapsed && "justify-center px-2",
            )}
          >
            <item.icon className="size-4 shrink-0" aria-hidden="true" />
            <span className={cn("truncate", collapsed && "sr-only")}>
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function ProfileBlock({
  collapsed,
  userEmail,
  onNavigate,
}: {
  collapsed: boolean;
  userEmail?: string | undefined;
  onNavigate?: (() => void) | undefined;
}) {
  const t = useTranslations("Admin.layout");
  const pathname = usePathname();
  const isActive =
    pathname === routes.admin.account ||
    pathname.startsWith(`${routes.admin.account}/`);
  const label = userEmail
    ? t("signedInAs", { email: userEmail })
    : t("profileLabel");
  const initials = userEmail ? userEmail.slice(0, 2).toUpperCase() : null;

  const avatar = (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-admin-nav-active text-[11px] font-bold text-admin-nav-active-foreground">
      {initials ?? <UserRound className="size-4" aria-hidden="true" />}
    </span>
  );

  if (collapsed) {
    return (
      <Link
        href={routes.admin.account}
        onClick={onNavigate}
        title={label}
        aria-label={label}
        aria-current={isActive ? "page" : undefined}
        className="flex items-center justify-center rounded-full transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-admin-focus/50"
      >
        {avatar}
      </Link>
    );
  }

  return (
    <Link
      href={routes.admin.account}
      onClick={onNavigate}
      title={label}
      aria-label={label}
      aria-current={isActive ? "page" : undefined}
      className="flex items-center gap-2 rounded-lg border border-admin-border bg-admin-canvas/60 px-2 py-2 transition-colors hover:bg-admin-hover-soft focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-admin-focus/50"
    >
      {avatar}
      <div className="min-w-0">
        {userEmail && (
          <p className="truncate text-xs font-semibold text-admin-foreground">
            {userEmail}
          </p>
        )}
        <p className="truncate text-[11px] text-muted-foreground">
          {t("profileLabel")}
        </p>
      </div>
    </Link>
  );
}

interface AdminSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  userEmail?: string | undefined;
}

export function AdminSidebar({
  collapsed,
  mobileOpen,
  onMobileOpenChange,
  userEmail,
}: AdminSidebarProps) {
  return (
    <>
      {/* Escritorio: colapsable */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-admin-border bg-admin-surface text-admin-foreground transition-[width] duration-200 lg:flex",
          collapsed ? "w-20" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-admin-border px-4",
            collapsed && "justify-center px-2",
          )}
        >
          <Link
            href={routes.admin.dashboard}
            className="flex items-center gap-2 font-extrabold tracking-tight text-admin-foreground"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-admin-nav-active text-xs font-bold text-admin-nav-active-foreground">
              CD
            </span>
            <span className={cn("text-sm", collapsed && "sr-only")}>
              CarDealer CMS
            </span>
          </Link>
        </div>

        <SidebarNav collapsed={collapsed} />

        <div className="border-t border-admin-border p-2">
          <ProfileBlock collapsed={collapsed} userEmail={userEmail} />
        </div>
      </aside>

      {/* Móvil: Sheet */}
      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent tone="admin"
          side="left"
          className="w-72 max-w-xs border-r border-admin-border bg-admin-surface p-0 text-admin-foreground"
        >
          <SheetHeader className="h-16 justify-center border-b border-admin-border">
            <SheetTitle className="font-heading text-sm font-extrabold tracking-tight text-admin-foreground">
              CarDealer CMS
            </SheetTitle>
          </SheetHeader>

          <SidebarNav
            collapsed={false}
            onNavigate={() => onMobileOpenChange(false)}
          />

          <SheetFooter className="border-t border-admin-border p-2">
            <ProfileBlock
              collapsed={false}
              userEmail={userEmail}
              onNavigate={() => onMobileOpenChange(false)}
            />
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
