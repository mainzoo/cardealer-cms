"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  parseAsInteger,
  parseAsString,
  useQueryStates,
} from "nuqs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEFAULT_CLASSIFIED_SORT,
  isClassifiedSort,
  UNASSIGNED_LOCATION_FILTER,
  type ClassifiedSort,
} from "./classifieds-query";

const STATUS_VALUES = ["LIVE", "DRAFT", "SOLD"] as const;
type FilterStatus = (typeof STATUS_VALUES)[number];

const ALL_FILTER = "ALL";

function isFilterStatus(value: string): value is FilterStatus {
  return (STATUS_VALUES as readonly string[]).includes(value);
}

interface ClassifiedsFilterProps {
  locations: { id: number; name: string }[];
}

export function ClassifiedsFilter({ locations }: ClassifiedsFilterProps) {
  const t = useTranslations("Admin.classifieds");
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

  // Sincroniza el input ante navegación externa sin pisar lo que se escribe.
  if (externalQuery !== lastQuery) {
    setLastQuery(externalQuery);

    if (externalQuery.trim() !== search.trim()) {
      setSearch(externalQuery);
    }
  }

  // Debounce para no navegar en cada tecla.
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

  const activeStatus: FilterStatus | "ALL" =
    filters.status !== null && isFilterStatus(filters.status)
      ? filters.status
      : "ALL";

  const locationParam = filters.locationId;
  const activeLocation =
    locationParam === UNASSIGNED_LOCATION_FILTER ||
    (locationParam !== null && /^\d+$/.test(locationParam))
      ? locationParam
      : ALL_FILTER;

  const activeSort: ClassifiedSort =
    filters.sort !== null && isClassifiedSort(filters.sort)
      ? filters.sort
      : DEFAULT_CLASSIFIED_SORT;

  const options: { value: FilterStatus | "ALL"; label: string }[] = [
    { value: "ALL", label: t("filters.all") },
    { value: "LIVE", label: t("filters.live") },
    { value: "DRAFT", label: t("filters.draft") },
    { value: "SOLD", label: t("filters.sold") },
  ];

  const handleStatusChange = (value: FilterStatus | "ALL") => {
    void setFilters({ status: value === "ALL" ? null : value, page: 1 });
  };

  const handleLocationChange = (value: string | null) => {
    void setFilters({
      locationId: value === null || value === ALL_FILTER ? null : value,
      page: 1,
    });
  };

  const handleSortChange = (value: string | null) => {
    if (value === null || !isClassifiedSort(value)) return;

    void setFilters({
      sort: value === DEFAULT_CLASSIFIED_SORT ? null : value,
      page: 1,
    });
  };

  const clearSearch = () => {
    setSearch("");
    void setFilters({ q: null, page: 1 });
  };

  return (
    <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="relative w-full sm:max-w-xs">
        <Search
          className="absolute top-2.5 left-2.5 size-4 text-muted-foreground"
          aria-hidden="true"
        />
        <Input tone="admin"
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
            className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-admin-hover-soft hover:text-admin-foreground focus-visible:ring-3 focus-visible:ring-admin-focus/50 focus-visible:outline-none"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex w-full flex-wrap items-center justify-end gap-2 lg:w-auto lg:flex-1">
        <Select
          value={activeLocation}
          onValueChange={handleLocationChange}
          items={[
            { value: ALL_FILTER, label: t("filters.location.all") },
            {
              value: UNASSIGNED_LOCATION_FILTER,
              label: t("filters.location.unassigned"),
            },
            ...locations.map((location) => ({
              value: String(location.id),
              label: location.name,
            })),
          ]}
        >
          <SelectTrigger tone="admin"
            aria-label={t("filters.location.label")}
            className="w-[12rem] border-admin-border"
          >
            <SelectValue placeholder={t("filters.location.all")} />
          </SelectTrigger>
          <SelectContent tone="admin">
            <SelectItem value={ALL_FILTER}>
              {t("filters.location.all")}
            </SelectItem>
            <SelectItem value={UNASSIGNED_LOCATION_FILTER}>
              {t("filters.location.unassigned")}
            </SelectItem>
            {locations.map((location) => (
              <SelectItem key={location.id} value={String(location.id)}>
                {location.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={activeSort}
          onValueChange={handleSortChange}
          items={[
            { value: "created_desc", label: t("filters.sort.created_desc") },
            { value: "created_asc", label: t("filters.sort.created_asc") },
            { value: "location_asc", label: t("filters.sort.location_asc") },
          ]}
        >
          <SelectTrigger tone="admin"
            aria-label={t("filters.sort.label")}
            className="w-[13rem] border-admin-border"
          >
            <SelectValue placeholder={t("filters.sort.label")} />
          </SelectTrigger>
          <SelectContent tone="admin">
            <SelectItem value="created_desc">
              {t("filters.sort.created_desc")}
            </SelectItem>
            <SelectItem value="created_asc">
              {t("filters.sort.created_asc")}
            </SelectItem>
            <SelectItem value="location_asc">
              {t("filters.sort.location_asc")}
            </SelectItem>
          </SelectContent>
        </Select>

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
                variant={isActive ? "admin" : "admin-outline"}
                aria-pressed={isActive}
                className="border-admin-border"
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
