import type { CustomerStatus, LifecycleActorType } from "@prisma/client";
import { useTranslations } from "next-intl";
import { CustomerStatusControl } from "@/components/admin/customers/customer-status-control";

export interface CustomerLifecycleRow {
  id: number;
  oldStatus: CustomerStatus;
  newStatus: CustomerStatus;
  actorType: LifecycleActorType;
  actorId: string | null;
  source: string | null;
  correlationId: string | null;
  changedLabel: string;
}

export interface CustomerTableRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  vehicle: string | null;
  location: string | null;
  bookingLabel: string | null;
  status: CustomerStatus;
  history: CustomerLifecycleRow[];
}

interface CustomersTableProps {
  rows: CustomerTableRow[];
}

const headCellClass =
  "h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground";
const bodyCellClass = "px-3 py-3 align-middle text-sm text-foreground";

export function CustomersTable({ rows }: CustomersTableProps) {
  const t = useTranslations("Admin.customers");

  const statusLabels: Record<CustomerStatus, string> = {
    INTERESTED: t("filters.INTERESTED"),
    CONTACTED: t("filters.CONTACTED"),
    PURCHASED: t("filters.PURCHASED"),
    COLD: t("filters.COLD"),
  };

  const actorTypeLabels: Record<LifecycleActorType, string> = {
    SYSTEM: t("audit.actorTypes.SYSTEM"),
    ADMIN: t("audit.actorTypes.ADMIN"),
    CUSTOMER: t("audit.actorTypes.CUSTOMER"),
    MIGRATION: t("audit.actorTypes.MIGRATION"),
  };

  const sourceLabels: Record<string, string> = {
    MANUAL: t("audit.sources.MANUAL"),
    RESERVATION: t("audit.sources.RESERVATION"),
    SYSTEM: t("audit.sources.SYSTEM"),
    MIGRATION: t("audit.sources.MIGRATION"),
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full caption-bottom text-sm">
        <caption className="sr-only">{t("table.caption")}</caption>
        <thead>
          <tr className="border-b border-border">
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
            <th scope="col" className={`${headCellClass} min-w-[19rem]`}>
              {t("table.status")}
            </th>
            <th scope="col" className={`${headCellClass} min-w-[18rem]`}>
              {t("table.history")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={7}
                className="px-3 py-10 text-center text-sm text-muted-foreground"
              >
                {t("table.empty")}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-border transition-colors last:border-0 hover:bg-muted/50"
              >
                <td className={bodyCellClass}>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium text-foreground">
                      {row.name}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {row.email}
                    </span>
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
                  {row.bookingLabel ?? t("values.noBookingDate")}
                </td>
                <td className={`${bodyCellClass} min-w-[19rem]`}>
                  <CustomerStatusControl
                    id={row.id}
                    name={row.name}
                    status={row.status}
                  />
                </td>
                <td className={`${bodyCellClass} min-w-[18rem]`}>
                  {row.history.length === 0 ? (
                    <span className="text-xs text-muted-foreground">
                      {t("audit.empty")}
                    </span>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {row.history.map((event) => (
                        <li
                          key={event.id}
                          className="rounded-md border border-border/60 bg-muted/30 p-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-medium text-foreground">
                              {statusLabels[event.oldStatus]} →{" "}
                              {statusLabels[event.newStatus]}
                            </span>
                            <span className="text-muted-foreground">
                              · {event.changedLabel}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-muted-foreground">
                            <span>
                              {t("audit.source")}:{" "}
                              {event.source !== null
                                ? (sourceLabels[event.source] ?? event.source)
                                : "—"}
                            </span>
                            <span>
                              {t("audit.actor")}:{" "}
                              {actorTypeLabels[event.actorType]}
                              {event.actorId !== null
                                ? ` · ${event.actorId.slice(0, 8)}`
                                : ""}
                            </span>
                            {event.correlationId !== null && (
                              <span title={event.correlationId}>
                                {t("audit.correlation")}:{" "}
                                {event.correlationId.slice(0, 8)}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
