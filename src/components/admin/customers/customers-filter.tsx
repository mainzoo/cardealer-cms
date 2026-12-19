"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  buildCustomersHref,
  DEFAULT_CUSTOMER_SORT,
  isCustomerSort,
  isCustomerStatus,
  type CustomerQueryPatch,
  type CustomerSort,
  type CustomerStatusFilter,
} from "./customers-query";

const SEARCH_DEBOUNCE_MS = 350;

interface CustomersFilterProps {
  locations: { id: number; name: string }[];
}

export function CustomersFilter({ locations }: CustomersFilterProps) {
  const t = useTranslations("Admin.customers");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const urlQuery = searchParams.get("q") ?? "";
  const trimmedUrlQuery = urlQuery.trim();
  const [search, setSearch] = useState(urlQuery);
  const [lastUrlQuery, setLastUrlQuery] = useState(urlQuery);

  // Sincroniza el input ante navegación externa (atrás/adelante, enlaces)
  // sin pisar los espacios que el usuario esté escribiendo. Se ajusta durante
  // el render para evitar un efecto con setState.
  if (urlQuery !== lastUrlQuery) {
    setLastUrlQuery(urlQuery);

    if (trimmedUrlQuery !== search.trim()) {
      setSearch(urlQuery);
    }
  }

  const navigate = useCallback(
    (patch: CustomerQueryPatch) => {
      const href = buildCustomersHref(
        pathname,
        new URLSearchParams(searchParams.toString()),
        patch,
      );

      startTransition(() => {
        router.replace(href, { scroll: false });
      });
    },
    [pathname, router, searchParams],
  );

  // Búsqueda con retardo para no disparar una navegación por tecla.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = search.trim();

      if (next !== trimmedUrlQuery) {
        navigate({ q: next === "" ? null : next, page: null });
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [navigate, search, trimmedUrlQuery]);

  const statusParam = searchParams.get("status");
  const activeStatus: CustomerStatusFilter =
    statusParam !== null && isCustomerStatus(statusParam)
      ? statusParam
      : "ALL";

  const locationParam = searchParams.get("locationId");
  const activeLocation =
    locationParam === "unassigned" ||
    (locationParam !== null && /^\d+$/.test(locationParam))
      ? locationParam
      : "ALL";

  const sortParam = searchParams.get("sort");
  const activeSort: CustomerSort =
    sortParam !== null && isCustomerSort(sortParam)
      ? sortParam
      : DEFAULT_CUSTOMER_SORT;

  const options: { value: CustomerStatusFilter; label: string }[] = [
    { value: "ALL", label: t("filters.all") },
    { value: "INTERESTED", label: t("filters.INTERESTED") },
    { value: "CONTACTED", label: t("filters.CONTACTED") },
    { value: "PURCHASED", label: t("filters.PURCHASED") },
    { value: "COLD", label: t("filters.COLD") },
  ];

  const handleStatusChange = (value: CustomerStatusFilter) => {
    navigate({ status: value === "ALL" ? null : value, page: null });
  };

  const handleLocationChange = (value: string) => {
    navigate({ locationId: value === "ALL" ? null : value, page: null });
  };

  const handleSortChange = (value: CustomerSort) => {
    navigate({
      sort: value === DEFAULT_CUSTOMER_SORT ? null : value,
      page: null,
    });
  };

  const clearSearch = () => {
    setSearch("");
    navigate({ q: null, page: null });
  };


  return (
    <div
      aria-busy={isPending}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="relative w-full sm:max-w-xs">
        <Search
          className="absolute top-2.5 left-2.5 size-4 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.label")}
          className="pr-8 pl-9"
        />
        {search !== "" && (
          <button
            type="button"
            onClick={clearSearch}
            aria-label={t("search.clear")}
            title={t("search.clear")}
            className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="customers-location-filter" className="sr-only">
          {t("filters.location.label")}
        </label>
        <select
          id="customers-location-filter"
          value={activeLocation}
          onChange={(event) => handleLocationChange(event.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground shadow-sm transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <option value="ALL">{t("filters.location.all")}</option>
          <option value="unassigned">{t("filters.location.unassigned")}</option>
          {locations.map((location) => (
            <option key={location.id} value={String(location.id)}>
              {location.name}
            </option>
          ))}
        </select>

        <label htmlFor="customers-sort" className="sr-only">
          {t("sort.label")}
        </label>
        <select
          id="customers-sort"
          value={activeSort}
          onChange={(event) =>
            handleSortChange(event.target.value as CustomerSort)
          }
          className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground shadow-sm transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <option value="created_desc">{t("sort.created_desc")}</option>
          <option value="created_asc">{t("sort.created_asc")}</option>
          <option value="name_asc">{t("sort.name_asc")}</option>
          <option value="status_asc">{t("sort.status_asc")}</option>
        </select>

        <div
          role="group"
          aria-label={t("filters.label")}
          className="flex flex-wrap items-center gap-1.5"
        >
          {options.map((option) => {
            const isActive = activeStatus === option.value;

            return (
              <Button
                key={option.value}
                type="button"
                size="sm"
                variant={isActive ? "default" : "outline"}
                aria-pressed={isActive}
                className="border-border"
                onClick={() => handleStatusChange(option.value)}
              >
                {option.label}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
