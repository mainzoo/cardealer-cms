import React from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRight, CarFront } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { getTranslations } from "next-intl/server";

interface InventoryStatsSectionProps {
  totalStockCount: number;
}

export async function InventoryStatsSection({
  totalStockCount,
}: InventoryStatsSectionProps) {
  const t = await getTranslations("InventoryStats");

  return (
    <section className="rounded-2xl border border-stats-border bg-stats text-stats-foreground p-6 md:p-8 shadow-md">
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Columna Izquierda: Título y Descripción */}
        <div className="flex flex-col gap-2.5 lg:col-span-7">
          <h3 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("title")}
          </h3>
          <p className="text-sm leading-relaxed text-stats-foreground/80 sm:text-base">
            {t("subtitle")}
          </p>
        </div>

        {/* Columna Derecha: Total en Stock + Botón de Inventario */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-stats-border bg-brand-light/80 p-5 backdrop-blur-xs dark:bg-brand-dark/60 sm:flex-row sm:items-center lg:col-span-5 lg:flex-col lg:items-stretch xl:flex-row xl:items-center">
          <div className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <CarFront className="h-4 w-4 text-brand-primary-dark dark:text-brand-primary" />
              {t("vehiclesInStock")}
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold tracking-tight text-stats-foreground sm:text-4xl">
                {totalStockCount.toLocaleString()}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                {t("availableNow")}
              </span>
            </div>
          </div>

          <Button
            size="lg"
            className="shrink-0 gap-2 font-semibold shadow-sm shadow-brand-primary/20 bg-brand-primary text-brand-dark hover:bg-brand-primary-light"
            render={<Link href={routes.inventory} />}
          >
            {t("viewInventory")} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}