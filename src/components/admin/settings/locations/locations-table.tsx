"use client";

import { useTranslations } from "next-intl";
import {
  LocationRowActions,
  type LocationRowData,
} from "@/components/admin/settings/locations/location-row-actions";
import { Badge } from "@/components/ui/badge";

export type LocationTableRow = LocationRowData;

interface LocationsTableProps {
  rows: LocationTableRow[];
}

const COLUMN_COUNT = 8;

const headCellClass =
  "h-9 whitespace-nowrap px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground";
const bodyCellClass = "px-3 py-3 align-middle text-sm text-admin-foreground";

export function LocationsTable({ rows }: LocationsTableProps) {
  const t = useTranslations("Admin.settings.locations");

  return (
    <div className="overflow-x-auto rounded-xl border border-admin-border bg-admin-surface">
      <table className="w-full caption-bottom text-sm">
        <caption className="sr-only">{t("table.caption")}</caption>
        <thead>
          <tr className="border-b border-admin-border">
            <th scope="col" className={headCellClass}>{t("table.name")}</th>
            <th scope="col" className={headCellClass}>{t("table.address")}</th>
            <th scope="col" className={headCellClass}>{t("table.cityState")}</th>
            <th scope="col" className={headCellClass}>{t("table.phone")}</th>
            <th scope="col" className={`${headCellClass} w-28 text-center`}>{t("table.classifieds")}</th>
            <th scope="col" className={`${headCellClass} w-28 text-center`}>{t("table.reservations")}</th>
            <th scope="col" className={`${headCellClass} w-28`}>{t("table.status")}</th>
            <th scope="col" className={`${headCellClass} min-w-[10rem] text-right`}>{t("table.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={COLUMN_COUNT} className="px-3 py-10 text-center text-sm text-muted-foreground">
                {t("table.empty")}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id} className="border-b border-admin-border transition-colors last:border-0 hover:bg-admin-hover-soft/50">
                <td className={bodyCellClass}>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium text-admin-foreground">{row.name}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{row.slug}</span>
                  </div>
                </td>
                <td className={`${bodyCellClass} min-w-[12rem]`}>{row.address}</td>
                <td className={`${bodyCellClass} whitespace-nowrap`}>
                  {row.city}, {row.state} · {row.country}
                  {row.zipCode !== null && (
                    <span className="text-xs text-muted-foreground"> {row.zipCode}</span>
                  )}
                </td>
                <td className={`${bodyCellClass} whitespace-nowrap text-muted-foreground`}>
                  {row.primaryPhone ?? t("table.noPhone")}
                </td>
                <td className={`${bodyCellClass} text-center tabular-nums text-muted-foreground`}>
                  {row.classifiedsCount}
                </td>
                <td className={`${bodyCellClass} text-center tabular-nums text-muted-foreground`}>
                  {row.reservationsCount}
                </td>
                <td className={bodyCellClass}>
                  <Badge variant={row.isActive ? "admin" : "admin-outline"}>
                    {row.isActive ? t("status.active") : t("status.inactive")}
                  </Badge>
                </td>
                <td className={`${bodyCellClass} pr-4 text-right`}>
                  <div className="flex justify-end">
                    <LocationRowActions location={row} />
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
