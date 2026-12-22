"use client";

import type { CustomerStatus, LifecycleActorType, ReservationStatus } from "@prisma/client";
import { useTranslations } from "next-intl";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

/** Reserva resuelta por `correlationId` para un hito del timeline. */
export interface CustomerReservationContext {
  vehicle: string;
  scheduledLabel: string;
  status: ReservationStatus;
}

export interface CustomerLifecycleRow {
  id: number;
  oldStatus: CustomerStatus;
  newStatus: CustomerStatus;
  actorType: LifecycleActorType;
  actorId: string | null;
  source: string | null;
  reason: string | null;
  correlationId: string | null;
  changedLabel: string;
  reservationContext: CustomerReservationContext | null;
}

interface CustomerLifecycleTimelineProps {
  customerEmail: string;
  events: CustomerLifecycleRow[];
}

/** Fuentes que se originan en el flujo de reservas y ventas. */
const RESERVATION_SOURCES = new Set(["RESERVATION", "SALE_CLOSING"]);

/**
 * Línea de tiempo de `customer_lifecycle` que se renderiza en una subfila a
 * ancho completo cuando la fila del cliente está expandida. El estado de
 * expansión vive en `CustomersTable` (chevron de la primera celda).
 */
export function CustomerLifecycleTimeline({
  customerEmail,
  events,
}: CustomerLifecycleTimelineProps) {
  const t = useTranslations("Admin.customers");
  const tReservations = useTranslations("Admin.reservations");

  const reservationStatusLabel = (value: ReservationStatus): string => {
    switch (value) {
      case "PENDING":
        return tReservations("statuses.PENDING");
      case "CONFIRMED":
        return tReservations("statuses.CONFIRMED");
      case "COMPLETED":
        return tReservations("statuses.COMPLETED");
      case "CANCELLED":
        return tReservations("statuses.CANCELLED");
      case "NO_SHOW":
        return tReservations("statuses.NO_SHOW");
    }
  };

  const statusLabels: Record<CustomerStatus, string> = {
    INTERESTED: t("filters.INTERESTED"),
    CONTACTED: t("filters.CONTACTED"),
    PURCHASED: t("filters.PURCHASED"),
    COLD: t("filters.COLD"),
  };

  const transitionLabel = (event: CustomerLifecycleRow): string => {
    if (event.reason === "REPEAT_PURCHASE") {
      return t("audit.repeatPurchase");
    }

    if (event.reason === "REPEAT_RESERVATION") {
      return t("audit.repeatReservation");
    }

    if (event.reason === "CREATED") {
      return `${t("audit.created")} → ${statusLabels.INTERESTED}`;
    }

    return `${statusLabels[event.oldStatus]} → ${statusLabels[event.newStatus]}`;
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

  return (
    <section aria-label={t("audit.title")} className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("audit.title")}
      </h3>

      {events.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("audit.empty")}</p>
      ) : (
        <ol className="flex flex-col gap-3 border-l border-border pl-4">
          {events.map((event) => (
            <li key={event.id} className="relative">
              <span
                aria-hidden="true"
                className="absolute top-1 -left-[1.32rem] size-2 rounded-full bg-primary"
              />

              <div className="flex flex-wrap items-center gap-1 text-xs">
                <span className="font-medium text-foreground">
                  {transitionLabel(event)}
                </span>
                <span className="text-muted-foreground">
                  · {event.changedLabel}
                </span>
              </div>

              {event.reason === "CREATED" && (
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {t("audit.reason")}: CREATED
                </p>
              )}

              {event.reservationContext !== null ? (
                <div className="mt-1 rounded-md border border-border/60 bg-background/40 px-2 py-1 text-[11px]">
                  <p className="font-medium text-foreground/80">
                    {event.reservationContext.vehicle}
                  </p>
                  <p className="text-muted-foreground">
                    {t("audit.contextSummary", {
                      scheduled: event.reservationContext.scheduledLabel,
                      status: reservationStatusLabel(
                        event.reservationContext.status,
                      ),
                    })}
                  </p>
                </div>
              ) : (
                event.source !== null &&
                RESERVATION_SOURCES.has(event.source) && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t("audit.contextUnavailable")}
                  </p>
                )
              )}

              <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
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
      )}
    </section>
  );
}
