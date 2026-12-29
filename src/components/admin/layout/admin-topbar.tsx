"use client";

import {
  ArrowLeft,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Link, usePathname } from "@/i18n/navigation";
import { routes } from "@/config/routes";

interface AdminTopbarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
}

export function AdminTopbar({
  collapsed,
  onToggleCollapse,
  onOpenMobile,
}: AdminTopbarProps) {
  const t = useTranslations("Admin.layout");
  const tAccount = useTranslations("Auth.account");
  const tAdminAccount = useTranslations("Admin.account");
  const tDashboard = useTranslations("Admin.dashboard");
  const tClassifieds = useTranslations("Admin.classifieds");
  const tCustomers = useTranslations("Admin.customers");
  const tSettings = useTranslations("Admin.settings");
  const pathname = usePathname();

  const isWithin = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const resolveSectionTitle = () => {
    if (isWithin(routes.admin.account)) {
      return tAdminAccount("title");
    }
    if (isWithin(routes.admin.dashboard)) {
      return tDashboard("title");
    }
    if (isWithin(routes.admin.classifieds)) {
      return tClassifieds("title");
    }
    if (isWithin(routes.admin.customers)) {
      return tCustomers("title");
    }
    if (isWithin(routes.admin.settings)) {
      return tSettings("title");
    }
    return t("sectionTitle");
  };

  const sectionTitle = resolveSectionTitle();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-admin-border bg-admin-canvas/85 px-4 backdrop-blur-md sm:px-6">
      <Button
        type="button"
        variant="admin-ghost"
        size="icon-sm"
        className="text-admin-foreground hover:bg-admin-hover-soft lg:hidden"
        onClick={onOpenMobile}
        aria-label={t("openMenu")}
      >
        <Menu className="size-5" aria-hidden="true" />
      </Button>

      <Button
        type="button"
        variant="admin-ghost"
        size="icon-sm"
        className="hidden text-admin-foreground hover:bg-admin-hover-soft lg:inline-flex"
        onClick={onToggleCollapse}
        aria-label={collapsed ? t("expandSidebar") : t("collapseSidebar")}
        aria-expanded={!collapsed}
      >
        {collapsed ? (
          <PanelLeftOpen className="size-5" aria-hidden="true" />
        ) : (
          <PanelLeftClose className="size-5" aria-hidden="true" />
        )}
      </Button>

      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold text-admin-foreground">
          {sectionTitle}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <Link
          href={routes.home}
          aria-label={tAccount("backToSite")}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-admin-hover-soft hover:text-admin-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-admin-focus"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
          <span className="hidden whitespace-nowrap sm:inline">
            {tAccount("backToSite")}
          </span>
        </Link>
        <LocaleSwitcher className="border-admin-border text-admin-foreground hover:bg-admin-hover-soft dark:hover:bg-admin-hover-soft aria-expanded:bg-admin-hover-soft aria-expanded:text-admin-foreground" />
        <ThemeToggle
          className="border-admin-border text-admin-foreground hover:bg-admin-hover-soft"
          label={t("toggleTheme")}
        />
        <div aria-hidden="true" className="hidden h-6 w-px bg-admin-border sm:block" />
        <SignOutForm />
      </div>
    </header>
  );
}
