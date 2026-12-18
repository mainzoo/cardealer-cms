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

const STATUS_VALUES = ["LIVE", "DRAFT", "SOLD"] as const;
type FilterStatus = (typeof STATUS_VALUES)[number];

function isFilterStatus(value: string): value is FilterStatus {
  return (STATUS_VALUES as readonly string[]).includes(value);
}

export function ClassifiedsFilter() {
  const t = useTranslations("Admin.classifieds");
  const [filters, setFilters] = useQueryStates(
    {
      q: parseAsString,
      status: parseAsString,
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

  const options: { value: FilterStatus | "ALL"; label: string }[] = [
    { value: "ALL", label: t("filters.all") },
    { value: "LIVE", label: t("filters.live") },
    { value: "DRAFT", label: t("filters.draft") },
    { value: "SOLD", label: t("filters.sold") },
  ];

  const handleStatusChange = (value: FilterStatus | "ALL") => {
    void setFilters({ status: value === "ALL" ? null : value, page: 1 });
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
  );
}
