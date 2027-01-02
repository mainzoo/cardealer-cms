import React, { Suspense } from "react";
import { connection } from "next/server";
import { Link } from "@/i18n/navigation";
import { Heart } from "lucide-react";
import { routes } from "@/config/routes";
import { FavouriteCounter } from "@/components/layout/favourite-counter";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { DesktopNav, MobileNav } from "@/components/layout/nav-menu";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import {
  AccountMenu,
  AccountMenuFallback,
} from "@/components/layout/account-menu";
import { getSourceId } from "@/lib/source-id";
import { getValidFavouriteIds } from "@/lib/favourites";
import { getActiveLocations } from "@/lib/locations";
import { getTranslations } from "next-intl/server";
import { Phone, ChevronDown } from "lucide-react";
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
import type { ActiveLocation } from "@/config/types";

async function CounterWrapper() {
  await connection();
  const sourceId = await getSourceId();
  const initialIds = sourceId ? await getValidFavouriteIds(sourceId) : [];
  return (
    <FavouriteCounter
      key={initialIds.join(",")}
      initialCount={initialIds.length}
      initialIds={initialIds}
    />
  );
}

function FavouriteCounterFallback() {
  return (
    <div
      aria-hidden="true"
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-navbar-border bg-transparent text-navbar-foreground"
    >
      <Heart className="h-5 w-5 text-favorite-heart" />
    </div>
  );
}

function MobilePhoneDropdown({
  locations,
  callLocationsLabel,
  showroomPhonesLocationsLabel,
}: {
  locations: ActiveLocation[];
  callLocationsLabel: string;
  showroomPhonesLocationsLabel: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-xs font-semibold text-navbar-foreground hover:bg-navbar-hover dark:hover:bg-navbar-hover aria-expanded:bg-navbar-hover aria-expanded:text-navbar-foreground"
          >
            <Phone className="h-3.5 w-3.5 text-brand-dark shrink-0" />
            <span>{callLocationsLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 text-navbar-foreground/70 shrink-0" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{showroomPhonesLocationsLabel}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {locations.map((location) => {
            const phone =
              location.phones.find((item) => item.isPrimary) ?? location.phones[0];
            const cleanPhone = phone?.number.replace(/\D/g, "");
            if (!phone || !cleanPhone) return null;

            return (
              <DropdownMenuItem key={location.id}>
                <a
                  href={`tel:${cleanPhone}`}
                  className="flex items-center justify-between w-full py-1.5 px-1 text-xs font-medium text-foreground hover:text-primary transition-colors"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">
                      <strong className="font-semibold">{location.name}</strong>
                      {phone.label ? ` (${phone.label})` : ""}
                    </span>
                  </span>
                  <span className="font-semibold text-primary shrink-0 ml-2">{phone.number}</span>
                </a>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

async function LocationPhoneTicker() {
  const [locations, tNavigation, tContact] = await Promise.all([
    getActiveLocations(),
    getTranslations("Navigation"),
    getTranslations("Contact"),
  ]);

  return (
    <>
      {/* Desktop ticker: hidden md:flex */}
      <div className="hidden md:flex items-center gap-x-8 gap-y-1.5 flex-wrap justify-end">
        {locations.map((location) => {
          const phone =
            location.phones.find((item) => item.isPrimary) ?? location.phones[0];
          const cleanPhone = phone?.number.replace(/\D/g, "");
          if (!phone || !cleanPhone) return null;

          return (
            <a
              key={location.id}
              href={`tel:${cleanPhone}`}
              className="inline-flex items-center gap-2 transition-opacity hover:opacity-80"
            >
              <Phone className="h-4 w-4 shrink-0 text-brand-dark" />
              <span className="text-navbar-foreground/80">
                {location.name.toUpperCase()}
                {phone.label ? ` · ${phone.label}` : ""}:
              </span>
              <span className="font-semibold text-navbar-foreground">{phone.number}</span>
            </a>
          );
        })}
      </div>

      {/* Mobile dropdown: md:hidden */}
      <div className="flex md:hidden items-center justify-center w-full">
        <MobilePhoneDropdown
          locations={locations}
          callLocationsLabel={tNavigation("callLocations")}
          showroomPhonesLocationsLabel={tContact("showroomPhonesLocations")}
        />
      </div>
    </>
  );
}

interface MainNavigationProps {
  showFavouriteCounter?: boolean;
}

export function MainNavigation({
  showFavouriteCounter = true,
}: MainNavigationProps) {
  return (
    <div className="px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-screen-2xl items-center justify-between">
        <Link
          href={routes.home}
          className="text-xl font-bold tracking-tight text-navbar-foreground"
        >
          CarDealer CMS
        </Link>
        <div className="flex items-center gap-2">
          <div className="mr-4">
            <DesktopNav />
          </div>
          {showFavouriteCounter && (
            <Suspense fallback={<FavouriteCounterFallback />}>
              <CounterWrapper />
            </Suspense>
          )}
          <LocaleSwitcher />
          <ThemeToggle />
          <Suspense fallback={<AccountMenuFallback />}>
            <AccountMenu />
          </Suspense>
          <MobileNav />
        </div>
      </div>
    </div>
  );
}

function NavbarDecorativeLine() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-linear-to-r from-brand-dark via-brand-secondary to-brand-dark"
    />
  );
}

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-navbar-border bg-navbar/85 text-navbar-foreground backdrop-blur-md supports-[backdrop-filter]:bg-navbar/75">
      {/* Top contact ticker (~38px) */}
      <div className="border-b border-navbar-border bg-transparent text-navbar-foreground">
        <div className="mx-auto flex w-full max-w-screen-2xl flex-wrap items-center justify-center gap-x-8 gap-y-1.5 px-4 py-2.5 text-xs font-medium tracking-wide sm:justify-end sm:px-6 sm:text-sm lg:px-8">
          <Suspense fallback={<span className="h-5" aria-hidden="true" />}>
            <LocationPhoneTicker />
          </Suspense>
        </div>
      </div>

      <MainNavigation />

      <NavbarDecorativeLine />
    </header>
  );
}

export function AuthHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-navbar-border bg-navbar/85 text-navbar-foreground backdrop-blur-md supports-[backdrop-filter]:bg-navbar/75">
      <MainNavigation showFavouriteCounter={false} />

      <NavbarDecorativeLine />
    </header>
  );
}
