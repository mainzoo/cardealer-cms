"use client";

import type { CustomerStatus, LifecycleActorType } from "@prisma/client";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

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

interface CustomerLifecycleHistoryProps {
  customerName: string;
  customerEmail: string;
  events: CustomerLifecycleRow[];
}

/** Fuentes que se originan en el flujo de reservas y ventas. */
const RESERVATION_SOURCES = new Set(["RESERVATION", "SALE_CLOSING"]);

export function CustomerLifecycleHistory({
  customerName,
  customerEmail,
  events,
}: CustomerLifecycleHistoryProps) {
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
    SALE_CLOSING: t("audit.sources.SALE_CLOSING"),
    SYSTEM: t("audit.sources.SYSTEM"),
    MIGRATION: t("audit.sources.MIGRATION"),
  };

  if (events.length === 0) {
    return (
      <span className="text-xs text-muted-foreground">{t("audit.empty")}</span>
    );
  }

  return (
    <Collapsible>
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="group gap-1.5 text-muted-foreground hover:text-foreground"
            aria-label={t("audit.expand", { name: customerName })}
            title={t("audit.expand", { name: customerName })}
          />
        }
      >
        <ChevronRight
          className="size-3.5 transition-transform group-aria-expanded:rotate-90"
          aria-hidden="true"
        />
        {t("audit.trigger", { count: events.length })}
      </CollapsibleTrigger>

      <CollapsibleContent className="pt-2">
        <ol className="flex max-h-80 flex-col gap-1.5 overflow-y-auto">
          {events.map((event) => (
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
                  {t("audit.actor")}: {actorTypeLabels[event.actorType]}
                  {event.actorId !== null ? ` · ${event.actorId}` : ""}
                </span>
              </div>

              {event.correlationId !== null && (
                <p
                  className="mt-1 break-all font-mono text-[11px] text-muted-foreground"
                  title={event.correlationId}
                >
                  {t("audit.correlation")}: {event.correlationId}
                </p>
              )}

              {event.source !== null && RESERVATION_SOURCES.has(event.source) && (
                <Link
                  href={`${routes.admin.reservations}?q=${encodeURIComponent(customerEmail)}`}
                  className="mt-1 inline-block text-[11px] font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("audit.viewReservations")}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}
