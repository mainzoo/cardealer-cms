import type { CustomerStatus, ReservationStatus } from "@prisma/client";
import { useTranslations } from "next-intl";
import { CustomerStatusControl } from "@/components/admin/customers/customer-status-control";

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
}

interface CustomersTableProps {
  rows: CustomerTableRow[];
}

const COLUMN_COUNT = 6;

const headCellClass =
  "h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground";
const bodyCellClass = "px-3 py-3 align-middle text-sm text-foreground";

export function CustomersTable({ rows }: CustomersTableProps) {
  const t = useTranslations("Admin.customers");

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
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
