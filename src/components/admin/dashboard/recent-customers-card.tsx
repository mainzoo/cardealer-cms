import type { CustomerStatus } from "@prisma/client";
import { Link } from "@/i18n/navigation";
import { routes } from "@/config/routes";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface RecentCustomerRow {
  id: number;
  name: string;
  email: string;
  status: CustomerStatus;
  statusLabel: string;
  /** Fecha ya formateada con el locale. */
  dateLabel: string;
}

interface RecentCustomersCardProps {
  title: string;
  description: string;
  viewAllLabel: string;
  emptyLabel: string;
  headers: {
    customer: string;
    status: string;
    date: string;
  };
  rows: RecentCustomerRow[];
  className?: string | undefined;
}

const statusVariant: Record<
  CustomerStatus,
  "admin" | "admin-outline" | "destructive"
> = {
  ACTIVE: "admin",
  INACTIVE: "admin-outline",
};

const headCellClass =
  "h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground";
const bodyCellClass = "px-3 py-3 align-middle text-sm text-admin-foreground";

export function RecentCustomersCard({
  title,
  description,
  viewAllLabel,
  emptyLabel,
  headers,
  rows,
  className,
}: RecentCustomersCardProps) {
  return (
    <Card variant="admin" className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
        <CardAction>
          <Link
            href={routes.admin.customers}
            className="text-xs font-semibold text-admin-accent-ink underline-offset-4 hover:underline"
          >
            {viewAllLabel}
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed border-admin-border bg-admin-hover-soft/40 px-4 py-8 text-center text-sm text-muted-foreground">
            {emptyLabel}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full caption-bottom text-sm">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="border-b border-admin-border">
                  <th scope="col" className={headCellClass}>
                    {headers.customer}
                  </th>
                  <th scope="col" className={headCellClass}>
                    {headers.status}
                  </th>
                  <th scope="col" className={headCellClass}>
                    {headers.date}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-admin-border transition-colors last:border-0 hover:bg-admin-hover-soft/50"
                  >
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
                    <td className={bodyCellClass}>
                      <Badge variant={statusVariant[row.status]}>
                        {row.statusLabel}
                      </Badge>
                    </td>
                    <td
                      className={`${bodyCellClass} whitespace-nowrap text-muted-foreground`}
                    >
                      {row.dateLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
