"use client";

import { Fragment, useState } from "react";
import type { CustomerStatus, ReservationStatus } from "@prisma/client";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { CustomerStatusControl } from "@/components/admin/customers/customer-status-control";
import {
  CustomerLifecycleTimeline,
  type CustomerLifecycleRow,
} from "@/components/admin/customers/customer-lifecycle-timeline";
import { Button } from "@/components/ui/button";

export type { CustomerLifecycleRow };

export interface CustomerTableRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  vehicle: string | null;
  location: string | null;
  bookingLabel: string | null;
  /** `createdAt` de la reserva usada como contexto (activa o completada). */
  reservationCreatedLabel: string | null;
  status: CustomerStatus;
  /** Reserva PENDING/CONFIRMED vigente, si existe. */
  activeReservationStatus: ReservationStatus | null;
  /** Total de reservas del cliente (apoyo, no sustituye `Customer.status`). */
  reservationsTotal: number;
  reservationsCompleted: number;
  history: CustomerLifecycleRow[];
}

interface CustomersTableProps {
  rows: CustomerTableRow[];
}

const COLUMN_COUNT = 7;

const headCellClass =
  "h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground";
const bodyCellClass = "px-3 py-3 align-middle text-sm text-foreground";

export function CustomersTable({ rows }: CustomersTableProps) {
  const t = useTranslations("Admin.customers");
  const [expandedIds, setExpandedIds] = useState<number[]>([]);

  const toggleRow = (id: number) => {
    setExpandedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full caption-bottom text-sm">
        <caption className="sr-only">{t("table.caption")}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="h-9 w-10 px-3 text-left align-middle">
              <span className="sr-only">{t("audit.columnLabel")}</span>
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.customer")}
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.phone")}
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.vehicle")}
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.location")}
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.bookingDate")}
            </th>
            <th scope="col" className={`${headCellClass} min-w-[16rem]`}>
              {t("table.status")}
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
              const historyPanelId = `customer-history-${row.id}`;

              return (
                <Fragment key={row.id}>
                  <tr className="border-b border-border transition-colors hover:bg-muted/50">
                    <td className="w-10 px-3 py-3 align-top">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-expanded={isExpanded}
                        aria-controls={historyPanelId}
                        aria-label={
                          isExpanded
                            ? t("audit.collapse", { name: row.name })
                            : t("audit.expand", { name: row.name })
                        }
                        title={
                          isExpanded
                            ? t("audit.collapse", { name: row.name })
                            : t("audit.expand", { name: row.name })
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
                        <span className="font-medium text-foreground">
                          {row.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {row.email}
                        </span>
                        {row.reservationsTotal > 0 && (
                          <span className="text-xs text-muted-foreground">
                            {t("table.reservationCount", {
                              completed: row.reservationsCompleted,
                              total: row.reservationsTotal,
                            })}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={bodyCellClass}>
                      {row.phone !== null ? (
                        <a
                          href={`tel:${row.phone}`}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {row.phone}
                        </a>
                      ) : (
                        <span className="text-muted-foreground">
                          {t("values.noPhone")}
                        </span>
                      )}
                    </td>
                    <td className={bodyCellClass}>
                      {row.vehicle !== null ? (
                        <span className="line-clamp-2">{row.vehicle}</span>
                      ) : (
                        <span className="text-muted-foreground">
                          {t("values.noVehicle")}
                        </span>
                      )}
                    </td>
                    <td className={bodyCellClass}>
                      {row.location !== null ? (
                        row.location
                      ) : (
                        <span className="text-muted-foreground">
                          {t("values.noLocation")}
                        </span>
                      )}
                    </td>
                    <td
                      className={`${bodyCellClass} whitespace-nowrap text-muted-foreground`}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span>{row.bookingLabel ?? t("values.noBookingDate")}</span>
                        {row.reservationCreatedLabel !== null && (
                          <span className="text-xs">
                            {t("table.reservationCreated", {
                              date: row.reservationCreatedLabel,
                            })}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={`${bodyCellClass} min-w-[16rem]`}>
                      <CustomerStatusControl
                        id={row.id}
                        name={row.name}
                        status={row.status}
                        activeReservationStatus={row.activeReservationStatus}
                      />
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr
                      id={historyPanelId}
                      className="border-b border-border bg-muted/20"
                    >
                      <td colSpan={COLUMN_COUNT} className="px-3 py-4">
                        <CustomerLifecycleTimeline
                          customerEmail={row.email}
                          events={row.history}
                        />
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
