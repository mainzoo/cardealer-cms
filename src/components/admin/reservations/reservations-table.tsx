"use client";

import { Fragment, useState } from "react";
import type { CustomerStatus, ReservationStatus } from "@prisma/client";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { ReservationActions } from "@/components/admin/reservations/reservation-actions";
import {
  ReservationLifecycleTimeline,
  type ReservationLifecycleEvent,
} from "@/components/admin/reservations/reservation-lifecycle-timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface ReservationTableRow {
  id: number;
  status: ReservationStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  customerStatus: CustomerStatus;
  vehicle: string;
  vehicleSlug: string;
  location: string | null;
  locationTimezone: string | null;
  scheduledLabel: string;
  scheduledAtIso: string;
  createdLabel: string;
  history: ReservationLifecycleEvent[];
}

interface ReservationsTableProps {
  rows: ReservationTableRow[];
}

const COLUMN_COUNT = 7;

const headCellClass =
  "h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground";
const bodyCellClass = "px-3 py-3 align-top text-sm text-admin-foreground";

const statusVariant: Record<
  ReservationStatus,
  "admin" | "admin-outline" | "destructive"
> = {
  PENDING: "admin-outline",
  CONFIRMED: "admin",
  COMPLETED: "admin-outline",
  CANCELLED: "destructive",
  NO_SHOW: "admin-outline",
};

export function ReservationsTable({ rows }: ReservationsTableProps) {
  const t = useTranslations("Admin.reservations");
  const [expandedIds, setExpandedIds] = useState<number[]>([]);

  const toggleRow = (id: number) => {
    setExpandedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  };

  const statusLabels: Record<ReservationStatus, string> = {
    PENDING: t("statuses.PENDING"),
    CONFIRMED: t("statuses.CONFIRMED"),
    COMPLETED: t("statuses.COMPLETED"),
    CANCELLED: t("statuses.CANCELLED"),
    NO_SHOW: t("statuses.NO_SHOW"),
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-admin-border bg-admin-surface">
      <table className="w-full caption-bottom text-sm">
        <caption className="sr-only">{t("table.caption")}</caption>
        <thead>
          <tr className="border-b border-admin-border">
            <th scope="col" className="h-9 w-10 px-3 text-left align-middle">
              <span className="sr-only">{t("history.columnLabel")}</span>
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.customer")}
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.vehicle")}
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.location")}
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.scheduled")}
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.status")}
            </th>
            <th scope="col" className={`${headCellClass} min-w-[10rem]`}>
              {t("table.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={COLUMN_COUNT}
                className="px-3 py-10 text-center text-sm text-muted-foreground"
              >
                {t("table.empty")}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const isExpanded = expandedIds.includes(row.id);
              const historyPanelId = `reservation-history-${row.id}`;

              return (
                <Fragment key={row.id}>
                  <tr
                    className="border-b border-admin-border transition-colors hover:bg-admin-hover-soft/50"
                  >
                    <td className="w-10 px-3 py-3 align-top">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="admin-ghost"
                        aria-expanded={isExpanded}
                        aria-controls={historyPanelId}
                        aria-label={
                          isExpanded
                            ? t("history.collapse", { name: row.customerName })
                            : t("history.expand", { name: row.customerName })
                        }
                        title={
                          isExpanded
                            ? t("history.collapse", { name: row.customerName })
                            : t("history.expand", { name: row.customerName })
                        }
                        onClick={() => toggleRow(row.id)}
                      >
                        {isExpanded ? (
                          <ChevronUp className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="size-3.5" aria-hidden="true" />
                        )}
                      </Button>
                    </td>
                    <td className={bodyCellClass}>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium text-admin-foreground">
                          {row.customerName}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {row.customerEmail}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {row.customerPhone ?? t("values.noPhone")}
                        </span>
                      </div>
                    </td>
                    <td className={`${bodyCellClass} min-w-[12rem]`}>
                      <div className="flex flex-col gap-0.5">
                        <span className="line-clamp-2">{row.vehicle}</span>
                        <span className="truncate font-mono text-[11px] text-muted-foreground">
                          {row.vehicleSlug}
                        </span>
                      </div>
                    </td>
                    <td className={bodyCellClass}>
                      {row.location !== null ? (
                        <div className="flex flex-col gap-0.5">
                          <span>{row.location}</span>
                          {row.locationTimezone !== null && (
                            <span className="text-xs text-muted-foreground">
                              {row.locationTimezone}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          {t("values.noLocation")}
                        </span>
                      )}
                    </td>
                    <td className={`${bodyCellClass} whitespace-nowrap`}>
                      <div className="flex flex-col gap-0.5">
                        <span>{row.scheduledLabel}</span>
                        <span className="text-xs text-muted-foreground">
                          {t("table.createdAt", { date: row.createdLabel })}
                        </span>
                      </div>
                    </td>
                    <td className={bodyCellClass}>
                      <Badge variant={statusVariant[row.status]}>
                        {statusLabels[row.status]}
                      </Badge>
                    </td>
                    <td className={`${bodyCellClass} min-w-[10rem]`}>
                      <ReservationActions
                        id={row.id}
                        status={row.status}
                        customerStatus={row.customerStatus}
                        customerName={row.customerName}
                        scheduledLabel={row.scheduledLabel}
                        scheduledAtIso={row.scheduledAtIso}
                      />
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr id={historyPanelId} className="border-b border-admin-border bg-admin-hover-soft/20">
                      <td colSpan={COLUMN_COUNT} className="px-3 py-4">
                        <ReservationLifecycleTimeline events={row.history} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
