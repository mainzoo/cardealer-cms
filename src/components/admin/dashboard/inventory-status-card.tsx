import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type InventoryTone = "live" | "draft" | "sold";

export interface InventoryBreakdownItem {
  key: string;
  label: string;
  count: number;
  /** Proporción sobre el total, en base 100. */
  percentage: number;
  tone: InventoryTone;
}

interface InventoryStatusCardProps {
  title: string;
  description: string;
  /** Texto ya formateado con el total, p. ej. "20 vehicles in the catalog". */
  totalLabel: string;
  locale: string;
  items: InventoryBreakdownItem[];
  className?: string | undefined;
}

const toneStyles: Record<
  InventoryTone,
  { bar: string; badge: "admin" | "admin-outline" }
> = {
  live: { bar: "bg-admin-accent-ink", badge: "admin" },
  draft: { bar: "bg-admin-border", badge: "admin-outline" },
  sold: { bar: "bg-chart-3", badge: "admin-outline" },
};

export function InventoryStatusCard({
  title,
  description,
  totalLabel,
  locale,
  items,
  className,
}: InventoryStatusCardProps) {
  const percentFormatter = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  });

  return (
    <Card variant="admin" className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {items.map((item) => {
          const styles = toneStyles[item.tone];
          const width = Math.min(Math.max(item.percentage, 0), 100);

          return (
            <div key={item.key} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={cn("size-2.5 shrink-0 rounded-full", styles.bar)}
                  />
                  <span className="truncate text-sm font-medium text-admin-foreground">
                    {item.label}
                  </span>
                  <Badge variant={styles.badge}>{item.count}</Badge>
                </div>
                <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                  {percentFormatter.format(item.percentage / 100)}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={item.label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(item.percentage)}
                className="h-2 w-full overflow-hidden rounded-full bg-admin-hover-soft"
              >
                <div
                  className={cn("h-full rounded-full", styles.bar)}
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          );
        })}

        <p className="text-xs text-muted-foreground">{totalLabel}</p>
      </CardContent>
    </Card>
  );
}
