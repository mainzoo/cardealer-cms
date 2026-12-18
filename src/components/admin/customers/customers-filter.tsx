"use client";

import { useEffect, useState } from "react";
import type { CustomerStatus } from "@prisma/client";
import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STATUS_VALUES = [
  "INTERESTED",
  "CONTACTED",
  "PURCHASED",
  "COLD",
] as const;
const SORT_VALUES = [
  "created_desc",
  "created_asc",
  "name_asc",
  "status_asc",
] as const;
type CustomerSort = (typeof SORT_VALUES)[number];

function isCustomerStatus(value: string): value is CustomerStatus {
  return (STATUS_VALUES as readonly string[]).includes(value);
}

function isCustomerSort(value: string): value is CustomerSort {
  return (SORT_VALUES as readonly string[]).includes(value);
}

interface CustomersFilterProps {
  locations: { id: number; name: string }[];
}

export function CustomersFilter({ locations }: CustomersFilterProps) {
  const t = useTranslations("Admin.customers");
  const [filters, setFilters] = useQueryStates(
    {
      q: parseAsString,
      status: parseAsString,
      locationId: parseAsString,
      sort: parseAsString,
      page: parseAsInteger,
    },
    { shallow: false },
  );
  const [search, setSearch] = useState(filters.q ?? "");
  const [lastQuery, setLastQuery] = useState(filters.q ?? "");
  const externalQuery = filters.q ?? "";

  // Ajusta el input cuando la URL cambia por navegación externa (atrás/adelante)
  // sin pisar los espacios que el usuario esté escribiendo.
  if (externalQuery !== lastQuery) {
    setLastQuery(externalQuery);

    if (externalQuery.trim() !== search.trim()) {
      setSearch(externalQuery);
    }
  }

  // Búsqueda con retardo para no disparar una navegación por tecla.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = search.trim();
      const current = (filters.q ?? "").trim();

      if (next !== current) {
        void setFilters({ q: next === "" ? null : next, page: 1 });
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [filters.q, search, setFilters]);

  const activeStatus =
    filters.status !== null && isCustomerStatus(filters.status)
      ? filters.status
      : "ALL";

  const activeLocation =
    filters.locationId === "unassigned" ||
    (filters.locationId !== null && /^\d+$/.test(filters.locationId))
      ? filters.locationId
      : "ALL";

  const activeSort =
    filters.sort !== null && isCustomerSort(filters.sort)
      ? filters.sort
      : "created_desc";

  const options: { value: CustomerStatus | "ALL"; label: string }[] = [
    { value: "ALL", label: t("filters.all") },
    { value: "INTERESTED", label: t("filters.INTERESTED") },
    { value: "CONTACTED", label: t("filters.CONTACTED") },
    { value: "PURCHASED", label: t("filters.PURCHASED") },
    { value: "COLD", label: t("filters.COLD") },
  ];

  const handleStatusChange = (value: CustomerStatus | "ALL") => {
    void setFilters({ status: value === "ALL" ? null : value, page: 1 });
  };

  const handleLocationChange = (value: string) => {
    void setFilters({ locationId: value === "ALL" ? null : value, page: 1 });
  };

  const handleSortChange = (value: CustomerSort) => {
    void setFilters({
      sort: value === "created_desc" ? null : value,
      page: 1,
    });
  };

  const clearSearch = () => {
    setSearch("");
    void setFilters({ q: null, page: 1 });
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
