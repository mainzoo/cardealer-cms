"use client";

import React, { useTransition } from "react";
import { hasLocale, useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { Globe, Check, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function LocaleSwitcher({ className }: { className?: string | undefined }) {
  const locale = useLocale();
  const t = useTranslations("Navigation");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const handleLocaleChange = (newLocale: string) => {
    if (!hasLocale(routing.locales, newLocale) || newLocale === locale) return;
    const search = typeof window !== "undefined" ? window.location.search : "";
    startTransition(() => {
      router.push(`${pathname}${search}`, { locale: newLocale });
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            disabled={isPending}
            className={cn(
              "h-9 gap-1.5 px-2.5 text-xs font-semibold border-navbar-border bg-transparent text-navbar-foreground hover:bg-navbar-hover dark:hover:bg-navbar-hover aria-expanded:bg-navbar-hover aria-expanded:text-navbar-foreground",
              className,
            )}
            aria-label={t("changeLanguage")}
          >
            {isPending ? (
              <LoaderCircle className="h-4 w-4 animate-spin text-navbar-foreground" />
            ) : (
              <Globe className="h-4 w-4 text-navbar-foreground" />
            )}
            <span className="uppercase">{locale}</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("language")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => handleLocaleChange("en")} className="flex items-center justify-between cursor-pointer">
            <span className="font-medium">English</span>
            {locale === "en" && <Check className="h-4 w-4 text-primary" />}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleLocaleChange("es")} className="flex items-center justify-between cursor-pointer">
            <span className="font-medium">Español</span>
            {locale === "es" && <Check className="h-4 w-4 text-primary" />}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
