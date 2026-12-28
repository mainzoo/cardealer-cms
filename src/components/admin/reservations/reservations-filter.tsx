"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  buildReservationsHref,
  DEFAULT_RESERVATION_SORT,
  isReservationSort,
  isReservationStatus,
  type ReservationQueryPatch,
  type ReservationSort,
  type ReservationStatusFilter,
} from "./reservations-query";

const SEARCH_DEBOUNCE_MS = 350;
const ALL_FILTER = "ALL";

interface ReservationsFilterProps {
  locations: { id: number; name: string }[];
}

export function ReservationsFilter({ locations }: ReservationsFilterProps) {
  const t = useTranslations("Admin.reservations");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const urlQuery = searchParams.get("q") ?? "";
  const trimmedUrlQuery = urlQuery.trim();
  const [search, setSearch] = useState(urlQuery);
  const [lastUrlQuery, setLastUrlQuery] = useState(urlQuery);

  // Sincroniza el input ante navegación externa (atrás/adelante, enlaces)
  // sin pisar los espacios que el usuario esté escribiendo.
  if (urlQuery !== lastUrlQuery) {
    setLastUrlQuery(urlQuery);

    if (trimmedUrlQuery !== search.trim()) {
      setSearch(urlQuery);
    }
  }

  const navigate = useCallback(
    (patch: ReservationQueryPatch) => {
      const href = buildReservationsHref(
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
  const activeStatus: ReservationStatusFilter =
    statusParam !== null && isReservationStatus(statusParam)
      ? statusParam
      : ALL_FILTER;

  const locationParam = searchParams.get("locationId");
  const activeLocation =
    locationParam !== null && /^\d+$/.test(locationParam)
      ? locationParam
      : ALL_FILTER;

  const sortParam = searchParams.get("sort");
  const activeSort: ReservationSort =
    sortParam !== null && isReservationSort(sortParam)
      ? sortParam
      : DEFAULT_RESERVATION_SORT;

  const options: { value: ReservationStatusFilter; label: string }[] = [
    { value: ALL_FILTER, label: t("filters.all") },
    { value: "PENDING", label: t("statuses.PENDING") },
    { value: "CONFIRMED", label: t("statuses.CONFIRMED") },
    { value: "COMPLETED", label: t("statuses.COMPLETED") },
    { value: "CANCELLED", label: t("statuses.CANCELLED") },
    { value: "NO_SHOW", label: t("statuses.NO_SHOW") },
  ];

  const handleStatusChange = (value: ReservationStatusFilter) => {
    navigate({ status: value === ALL_FILTER ? null : value, page: null });
  };

  const handleLocationChange = (value: string | null) => {
    navigate({
      locationId: value === null || value === ALL_FILTER ? null : value,
      page: null,
    });
  };

  const handleSortChange = (value: string | null) => {
    if (value === null || !isReservationSort(value)) return;

    navigate({
      sort: value === DEFAULT_RESERVATION_SORT ? null : value,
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
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="relative w-full lg:max-w-xs">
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
            ...locations.map((location) => ({
              value: String(location.id),
              label: location.name,
            })),
          ]}
        >
          <SelectTrigger tone="admin"
            aria-label={t("filters.location.label")}
            className="w-[11rem] border-admin-border"
          >
            <SelectValue placeholder={t("filters.location.all")} />
          </SelectTrigger>
          <SelectContent tone="admin">
            <SelectItem value={ALL_FILTER}>
              {t("filters.location.all")}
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
            { value: "scheduled_asc", label: t("sort.scheduled_asc") },
            { value: "scheduled_desc", label: t("sort.scheduled_desc") },
            { value: "created_desc", label: t("sort.created_desc") },
            { value: "created_asc", label: t("sort.created_asc") },
          ]}
        >
          <SelectTrigger tone="admin"
            aria-label={t("sort.label")}
            className="w-[12rem] border-admin-border"
          >
            <SelectValue placeholder={t("sort.label")} />
          </SelectTrigger>
          <SelectContent tone="admin">
            <SelectItem value="scheduled_asc">
              {t("sort.scheduled_asc")}
            </SelectItem>
            <SelectItem value="scheduled_desc">
              {t("sort.scheduled_desc")}
            </SelectItem>
            <SelectItem value="created_desc">{t("sort.created_desc")}</SelectItem>
            <SelectItem value="created_asc">{t("sort.created_asc")}</SelectItem>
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
