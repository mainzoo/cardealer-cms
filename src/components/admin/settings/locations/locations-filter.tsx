"use client";

import { useTranslations } from "next-intl";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { Button } from "@/components/ui/button";

const LOCATION_STATUS_FILTERS = ["all", "active", "inactive"] as const;
type LocationStatusFilter = (typeof LOCATION_STATUS_FILTERS)[number];

function isStatusFilter(value: string): value is LocationStatusFilter {
  return (LOCATION_STATUS_FILTERS as readonly string[]).includes(value);
}

export function LocationsFilter() {
  const t = useTranslations("Admin.settings.locations");
  const [filters, setFilters] = useQueryStates(
    { status: parseAsString, page: parseAsInteger },
    { shallow: false },
  );

  const activeStatus: LocationStatusFilter =
    filters.status !== null && isStatusFilter(filters.status)
      ? filters.status
      : "all";

  const options: { value: LocationStatusFilter; label: string }[] = [
    { value: "all", label: t("filters.all") },
    { value: "active", label: t("filters.active") },
    { value: "inactive", label: t("filters.inactive") },
  ];

  const handleChange = (value: LocationStatusFilter) => {
    void setFilters({ status: value === "all" ? null : value, page: null });
  };

  return (
    <div
      role="group"
      aria-label={t("filters.ariaLabel")}
      className="flex flex-wrap items-center gap-1.5"
    >
      {options.map((option) => {
        const isActive = activeStatus === option.value;

        return (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={isActive ? "admin-selected" : "admin-outline"}
            aria-pressed={isActive}
            onClick={() => handleChange(option.value)}
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  );
}
