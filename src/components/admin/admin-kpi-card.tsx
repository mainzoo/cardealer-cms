import type { LucideIcon } from "lucide-react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface AdminKpiCardProps {
  title: string;
  value: number;
  locale: string;
  /** Texto comparativo, p. ej. "vs. previous month". */
  comparison: string;
  /** Formato del valor principal; por defecto, número entero localizado. */
  valueFormat?: "number" | "currency" | "percentage" | undefined;
  /** Variación porcentual ya redondeada; `undefined` si no hay comparación. */
  change?: number | undefined;
  /** El periodo previo no tenía datos y el actual sí. */
  isNew?: boolean | undefined;
  /** Etiqueta localizada para el estado "nuevo". */
  newLabel?: string | undefined;
  icon?: LucideIcon | undefined;
}

export function AdminKpiCard({
  title,
  value,
  locale,
  comparison,
  valueFormat = "number",
  change,
  isNew = false,
  newLabel,
  icon: Icon,
}: AdminKpiCardProps) {
  const formattedValue = (() => {
    switch (valueFormat) {
      case "currency":
        return new Intl.NumberFormat(locale, {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        }).format(value);
      case "percentage":
        // `Intl` con `style: "percent"` multiplica por 100: se recibe la tasa.
        return new Intl.NumberFormat(locale, {
          style: "percent",
          maximumFractionDigits: 1,
        }).format(value / 100);
      default:
        return new Intl.NumberFormat(locale).format(value);
    }
  })();

  const hasChange = change !== undefined;
  const isNeutral = !hasChange || change === 0;
  const isPositive = hasChange && change > 0;

  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-admin-border bg-admin-surface p-5 text-admin-foreground shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h2>
        {Icon && (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-admin-hover-soft text-admin-foreground">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>

      <p className="text-3xl font-extrabold tracking-tight text-admin-foreground tabular-nums">
        {formattedValue}
      </p>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {hasChange && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums",
              isNeutral && "bg-admin-hover-soft text-muted-foreground",
              !isNeutral && isPositive && "bg-admin-nav-active/10 text-admin-accent-ink",
              !isNeutral &&
                !isPositive &&
                "bg-destructive/10 text-destructive",
            )}
          >
            {isNeutral ? (
              <Minus className="size-3.5" aria-hidden="true" />
            ) : isPositive ? (
              <TrendingUp className="size-3.5" aria-hidden="true" />
            ) : (
              <TrendingDown className="size-3.5" aria-hidden="true" />
            )}
            {isPositive ? "+" : ""}
            {change}%
          </span>
        )}

        {!hasChange && isNew && newLabel && (
          <span className="inline-flex items-center gap-1 rounded-full bg-admin-nav-active/10 px-2 py-0.5 font-semibold text-admin-accent-ink">
            {newLabel}
          </span>
        )}

        <span className="text-muted-foreground">{comparison}</span>
      </div>
    </article>
  );
}
