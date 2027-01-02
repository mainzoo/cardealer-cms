"use client";

import React, { Suspense } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { navLinks } from "@/config/constants";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export { navLinks };

function DesktopNavContent() {
  const pathname = usePathname();
  const t = useTranslations("Navigation");

  return (
    <nav aria-label={t("mainNavigation")} className="hidden md:flex items-center gap-6">
      {navLinks.map((link) => {
        const isActive = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "font-heading text-xs md:text-sm font-semibold uppercase tracking-wider transition-colors rounded-md px-2 py-1",
              isActive
                ? "text-navbar-foreground font-semibold bg-navbar-hover shadow-[inset_0_-2px_0_var(--brand-secondary)]"
                : "text-navbar-foreground/80 hover:text-navbar-foreground hover:bg-navbar-hover"
            )}
          >
            {t(link.key)}
          </Link>
        );
      })}
    </nav>
  );
}

export function DesktopNav() {
  return (
    <Suspense fallback={null}>
      <DesktopNavContent />
    </Suspense>
  );
}

function MobileNavContent() {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  const t = useTranslations("Navigation");

  return (
    <div className="md:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("openNavigationMenu")}
              className="text-navbar-foreground hover:bg-navbar-hover dark:hover:bg-navbar-hover aria-expanded:bg-navbar-hover aria-expanded:text-navbar-foreground"
            >
              <Menu className="h-5 w-5" />
            </Button>
          }
        />
        <SheetContent side="right" className="bg-background text-foreground">
          <SheetHeader>
            <SheetTitle className="text-left font-heading text-lg font-bold">
              CarDealer CMS
            </SheetTitle>
          </SheetHeader>
          <nav aria-label={t("mobileNavigation")} className="flex flex-col gap-2 px-4 py-2">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center rounded-md px-3 py-2.5 font-heading text-base font-semibold uppercase tracking-wide transition-colors",
                    isActive
                      ? "border-l-2 border-brand-secondary bg-brand-secondary/10 text-foreground font-semibold"
                      : "text-foreground/80 hover:bg-muted hover:text-foreground"
                  )}
                >
                  {t(link.key)}
                </Link>
              );
            })}
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function MobileNav() {
  return (
    <Suspense fallback={null}>
      <MobileNavContent />
    </Suspense>
  );
}
