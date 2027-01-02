"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

export interface MonthlySalesPoint {
  monthKey: string;
  label: string;
  sales: number;
  count: number;
}

interface SalesAreaChartProps {
  data: MonthlySalesPoint[];
  locale: string;
  title: string;
  description: string;
  emptyLabel: string;
  seriesLabel: string;
  countLabel: string;
  className?: string | undefined;
}

export function SalesAreaChart({
  data,
  locale,
  title,
  description,
  emptyLabel,
  seriesLabel,
  countLabel,
  className,
}: SalesAreaChartProps) {
  const chartConfig = {
    sales: {
      label: seriesLabel,
      color: "var(--admin-accent-ink)",
    },
  } satisfies ChartConfig;

  const compactCurrency = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  });

  const fullCurrency = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  const hasSales = data.some((point) => point.sales > 0);

  return (
    <Card variant="admin" className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {hasSales ? (
          <ChartContainer
            config={chartConfig}
            className="h-64 w-full aspect-auto"
          >
            <AreaChart
              data={data}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              accessibilityLayer
            >
              <defs>
                <linearGradient id="fillSales" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="var(--color-sales)"
                    stopOpacity={0.8}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--color-sales)"
                    stopOpacity={0.1}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="4 4" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={68}
                tickFormatter={(value: number) => compactCurrency.format(value)}
              />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    indicator="line"
                    formatter={(value, _name, item) => {
                      const point = item?.payload as
                        | MonthlySalesPoint
                        | undefined;

                      return (
                        <div className="grid w-full gap-1">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-muted-foreground">
                              {seriesLabel}
                            </span>
                            <span className="font-mono font-medium tabular-nums text-admin-foreground">
                              {fullCurrency.format(Number(value))}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-muted-foreground">
                              {countLabel}
                            </span>
                            <span className="font-mono font-medium tabular-nums text-admin-foreground">
                              {point?.count ?? 0}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                }
              />
              <Area
                dataKey="sales"
                type="monotone"
                fill="url(#fillSales)"
                stroke="var(--color-sales)"
                strokeWidth={2}
              />
            </AreaChart>
          </ChartContainer>
        ) : (
          <p className="flex h-64 items-center justify-center rounded-lg border border-dashed border-admin-border bg-admin-hover-soft/40 px-4 text-center text-sm text-muted-foreground">
            {emptyLabel}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
