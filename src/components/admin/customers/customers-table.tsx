import type { CustomerStatus } from "@prisma/client";
import { useTranslations } from "next-intl";
import { CustomerStatusControl } from "@/components/admin/customers/customer-status-control";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

export interface CustomerTableRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  status: CustomerStatus;
  /** Reservas PENDING/CONFIRMED del cliente. */
  activeReservations: number;
  /** Reservas COMPLETED del cliente. */
  completedReservations: number;
}

interface CustomersTableProps {
  rows: CustomerTableRow[];
}

const COLUMN_COUNT = 5;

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
            <th scope="col" className={`${headCellClass} w-28 text-center`}>
              {t("table.activeReservations")}
            </th>
            <th scope="col" className={`${headCellClass} w-28 text-center`}>
              {t("table.completedReservations")}
            </th>
            <th scope="col" className={`${headCellClass} min-w-[16rem]`}>
              {t("table.status")}
            </th>
            <th scope="col" className={`${headCellClass} text-right`}>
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
                    <span className="text-xs text-muted-foreground">
                      {row.phone ?? t("values.noPhone")}
                    </span>
                  </div>
                </td>
                <td
                  className={`${bodyCellClass} text-center tabular-nums text-muted-foreground`}
                >
                  {row.activeReservations}
                </td>
                <td
                  className={`${bodyCellClass} text-center tabular-nums text-muted-foreground`}
                >
                  {row.completedReservations}
                </td>
                <td className={`${bodyCellClass} min-w-[16rem]`}>
                  <CustomerStatusControl
                    id={row.id}
                    name={row.name}
                    status={row.status}
                  />
                </td>
                <td className={`${bodyCellClass} text-right`}>
                  <Button
                    variant="outline"
                    size="xs"
                    nativeButton={false}
                    render={
                      <Link
                        href={`${routes.admin.reservations}?customerId=${row.id}`}
                      />
                    }
                    className="border-border"
                  >
                    {t("table.viewReservations")}
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
