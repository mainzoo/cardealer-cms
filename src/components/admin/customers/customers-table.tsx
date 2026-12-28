"use client";

import { Fragment, useState } from "react";
import type { CustomerStatus } from "@prisma/client";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { CustomerStatusControl } from "@/components/admin/customers/customer-status-control";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

export type ActiveReservationStatus = "PENDING" | "CONFIRMED";

export interface CustomerActiveReservation {
  id: number;
  status: ActiveReservationStatus;
  /** Vehículo ya resuelto y legible (título o year/make/model/variant). */
  vehicleLabel: string;
  /** Fecha programada ya formateada con el locale. */
  scheduledAtLabel: string;
}

export interface CustomerTableRow {
  id: number;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  /** Fecha de alta ya formateada con el locale. */
  registeredAtLabel: string;
  status: CustomerStatus;
  /** Reservas PENDING/CONFIRMED del cliente. */
  activeReservations: number;
  /** Reservas COMPLETED del cliente. */
  completedReservations: number;
  /** Detalle de las reservas activas para la fila expandible. */
  activeReservationDetails: CustomerActiveReservation[];
}

interface CustomersTableProps {
  rows: CustomerTableRow[];
}

const COLUMN_COUNT = 8;

const headCellClass =
  "h-9 whitespace-nowrap px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground";
const bodyCellClass = "px-3 py-3 align-middle text-sm text-admin-foreground";

const customerStatusVariant: Record<
  CustomerStatus,
  "admin" | "admin-outline"
> = {
  ACTIVE: "admin",
  INACTIVE: "admin-outline",
};

const reservationStatusVariant: Record<
  ActiveReservationStatus,
  "admin-outline" | "admin"
> = {
  PENDING: "admin-outline",
  CONFIRMED: "admin",
};

export function CustomersTable({ rows }: CustomersTableProps) {
  const t = useTranslations("Admin.customers");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  return (
    <div className="overflow-x-auto rounded-xl border border-admin-border bg-admin-surface">
      <table className="w-full caption-bottom text-sm">
        <caption className="sr-only">{t("table.caption")}</caption>
        <thead>
          <tr className="border-b border-admin-border">
            <th scope="col" className="h-9 w-10 px-3 text-left align-middle">
              <span className="sr-only">{t("table.expandColumn")}</span>
            </th>
            <th scope="col" className={headCellClass}>
              {t("table.customer")}
            </th>
            <th scope="col" className={`${headCellClass} w-40`}>
              {t("table.phone")}
            </th>
            <th scope="col" className={`${headCellClass} w-32`}>
              {t("table.registered")}
            </th>
            <th scope="col" className={`${headCellClass} w-40 text-center`}>
              {t("table.activeReservations")}
            </th>
            <th scope="col" className={`${headCellClass} w-40 text-center`}>
              {t("table.completedReservations")}
            </th>
            <th scope="col" className={`${headCellClass} w-32 text-right`}>
              {t("table.status")}
            </th>
            <th scope="col" className={`${headCellClass} min-w-[10rem] text-right`}>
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
              const hasActiveReservations = row.activeReservations > 0;
              const isExpanded = expandedId === row.id;
              const detailsId = `customer-active-reservations-${row.id}`;

              return (
                <Fragment key={row.id}>
                  <tr className="border-b border-admin-border transition-colors last:border-0 hover:bg-admin-hover-soft/50">
                    <td className="w-10 px-3 py-3 align-top">
                      <Button
                        type="button"
                        variant="admin-ghost"
                        size="icon-xs"
                        aria-expanded={isExpanded}
                        aria-controls={detailsId}
                        aria-label={
                          isExpanded
                            ? t("table.collapse", { name: row.name })
                            : t("table.expand", { name: row.name })
                        }
                        title={
                          isExpanded
                            ? t("table.collapse", { name: row.name })
                            : t("table.expand", { name: row.name })
                        }
                        disabled={!hasActiveReservations}
                        onClick={() =>
                          setExpandedId((current) =>
                            current === row.id ? null : row.id,
                          )
                        }
                      >
                        {isExpanded ? (
                          <ChevronUp className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown
                            className="size-3.5"
                            aria-hidden="true"
                          />
                        )}
                      </Button>
                    </td>
                    <td className={bodyCellClass}>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium text-admin-foreground">
                          {row.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {row.email}
                        </span>
                      </div>
                    </td>
                    <td className={`${bodyCellClass} whitespace-nowrap text-muted-foreground`}>
                      {row.phone ?? t("table.noPhone")}
                    </td>
                    <td className={`${bodyCellClass} whitespace-nowrap text-muted-foreground`}>
                      {row.registeredAtLabel}
                    </td>
                    <td className={`${bodyCellClass} whitespace-nowrap text-center tabular-nums text-muted-foreground`}>
                      {t("table.activeBookings", {
                        count: row.activeReservations,
                      })}
                    </td>
                    <td className={`${bodyCellClass} whitespace-nowrap text-center tabular-nums text-muted-foreground`}>
                      {t("table.completedBookings", {
                        count: row.completedReservations,
                      })}
                    </td>
                    <td className={`${bodyCellClass} pr-4 text-right`}>
                      <div className="flex justify-end">
                        <Badge variant={customerStatusVariant[row.status]}>
                          {t(`filters.${row.status}`)}
                        </Badge>
                      </div>
                    </td>
                    <td className={`${bodyCellClass} pr-4 text-right`}>
                      <div className="flex justify-end">
                        <CustomerStatusControl
                          id={row.id}
                          name={row.name}
                          firstName={row.firstName}
                          lastName={row.lastName}
                          email={row.email}
                          phone={row.phone}
                          status={row.status}
                          activeReservations={row.activeReservations}
                        />
                      </div>
                    </td>
                  </tr>

                  {isExpanded && hasActiveReservations ? (
                    <tr id={detailsId} className="border-b border-admin-border bg-admin-hover-soft/30">
                      <td colSpan={COLUMN_COUNT} className="px-6 py-4">
                        <div className="flex flex-col gap-3">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {t("table.activeReservationsTitle")}
                          </h3>
                          {row.activeReservationDetails.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                              {t("table.noActiveReservations")}
                            </p>
                          ) : (
                            <ul className="flex flex-col gap-2">
                              {row.activeReservationDetails.map((reservation) => (
                                <li
                                  key={reservation.id}
                                  className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
                                >
                                  <span className="font-medium text-admin-foreground">
                                    {reservation.vehicleLabel}
                                  </span>
                                  <Badge
                                    variant={reservationStatusVariant[reservation.status]}
                                  >
                                    {t(
                                      `table.reservationStatuses.${reservation.status}`,
                                    )}
                                  </Badge>
                                  <span className="text-muted-foreground">
                                    {t("table.scheduled", {
                                      date: reservation.scheduledAtLabel,
                                    })}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <div>
                            <Button
                              variant="admin-outline"
                              size="xs"
                              nativeButton={false}
                              render={
                                <Link
                                  href={`${routes.admin.reservations}?customerId=${row.id}`}
                                />
                              }
                              className="border-admin-border"
                            >
                              {t("table.viewAllReservations")}
                            </Button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
