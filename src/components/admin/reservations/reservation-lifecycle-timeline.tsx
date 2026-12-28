"use client";

import type { LifecycleActorType, ReservationStatus } from "@prisma/client";
import { useTranslations } from "next-intl";

export interface ReservationLifecycleEvent {
  id: number;
  oldStatus: ReservationStatus | null;
  newStatus: ReservationStatus;
  oldScheduledLabel: string | null;
  newScheduledLabel: string | null;
  actorType: LifecycleActorType;
  actorId: string | null;
  reason: string | null;
  correlationId: string | null;
  changedLabel: string;
}

interface ReservationLifecycleTimelineProps {
  events: ReservationLifecycleEvent[];
}

/**
 * Línea de tiempo de `reservation_lifecycle` que se renderiza en una subfila a
 * ancho completo cuando la fila de la reserva está expandida. El estado de
 * expansión vive en `ReservationsTable` (botón `+` de la primera celda).
 */
export function ReservationLifecycleTimeline({
  events,
}: ReservationLifecycleTimelineProps) {
  const t = useTranslations("Admin.reservations");

  const statusLabels: Record<ReservationStatus, string> = {
    PENDING: t("statuses.PENDING"),
    CONFIRMED: t("statuses.CONFIRMED"),
    COMPLETED: t("statuses.COMPLETED"),
    CANCELLED: t("statuses.CANCELLED"),
    NO_SHOW: t("statuses.NO_SHOW"),
  };

  const actorTypeLabels: Record<LifecycleActorType, string> = {
    SYSTEM: t("audit.actorTypes.SYSTEM"),
    ADMIN: t("audit.actorTypes.ADMIN"),
    CUSTOMER: t("audit.actorTypes.CUSTOMER"),
    MIGRATION: t("audit.actorTypes.MIGRATION"),
  };

  return (
    <section aria-label={t("history.title")} className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("history.title")}
      </h3>

      {events.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("history.empty")}</p>
      ) : (
        <ol className="flex flex-col gap-3 border-l border-admin-border pl-4">
          {events.map((event) => {
            const oldLabel =
              event.oldStatus === null
                ? t("history.created")
                : statusLabels[event.oldStatus];

            return (
              <li key={event.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute top-1 -left-[1.32rem] size-2 rounded-full bg-admin-accent-ink"
                />

                <div className="flex flex-wrap items-center gap-1 text-xs">
                  <span className="font-medium text-admin-foreground">
                    {oldLabel} → {statusLabels[event.newStatus]}
                  </span>
                  <span className="text-muted-foreground">
                    · {event.changedLabel}
                  </span>
                </div>

                {(event.oldScheduledLabel !== null ||
                  event.newScheduledLabel !== null) && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("history.scheduledChange", {
                      oldValue: event.oldScheduledLabel ?? "—",
                      newValue: event.newScheduledLabel ?? "—",
                    })}
                  </p>
                )}

                <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  <span>
                    {t("history.actor")}: {actorTypeLabels[event.actorType]}
                    {event.actorId !== null
                      ? ` · ${event.actorId.slice(0, 8)}`
                      : ""}
                  </span>
                  {event.correlationId !== null && (
                    <span title={event.correlationId}>
                      {t("history.correlation")}:{" "}
                      {event.correlationId.slice(0, 8)}
                    </span>
                  )}
                </div>

                {event.reason !== null && (
                  <p className="mt-1 text-xs text-admin-foreground/80">
                    {t("history.reason")}:{" "}
                    {event.reason === "CUSTOMER_DEACTIVATED"
                      ? t("history.reasons.CUSTOMER_DEACTIVATED")
                      : event.reason}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
