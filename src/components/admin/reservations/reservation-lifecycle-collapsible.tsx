"use client";

import type { LifecycleActorType, ReservationStatus } from "@prisma/client";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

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

interface ReservationLifecycleCollapsibleProps {
  events: ReservationLifecycleEvent[];
}

export function ReservationLifecycleCollapsible({
  events,
}: ReservationLifecycleCollapsibleProps) {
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
    <Collapsible>
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="group gap-1.5 text-muted-foreground hover:text-foreground"
          />
        }
      >
        <ChevronRight
          className="size-3.5 transition-transform group-aria-expanded:rotate-90"
          aria-hidden="true"
        />
        {t("history.trigger", { count: events.length })}
      </CollapsibleTrigger>

      <CollapsibleContent className="pt-2">
        {events.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t("history.empty")}</p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {events.map((event) => {
              const oldLabel =
                event.oldStatus === null
                  ? t("history.created")
                  : statusLabels[event.oldStatus];

              return (
                <li
                  key={event.id}
                  className="rounded-md border border-border/60 bg-muted/30 p-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-medium text-foreground">
                      {oldLabel} → {statusLabels[event.newStatus]}
                    </span>
                    <span className="text-muted-foreground">
                      · {event.changedLabel}
                    </span>
                  </div>

                  {(event.oldScheduledLabel !== null ||
                    event.newScheduledLabel !== null) && (
                    <p className="mt-1 text-muted-foreground">
                      {t("history.scheduledChange", {
                        oldValue: event.oldScheduledLabel ?? "—",
                        newValue: event.newScheduledLabel ?? "—",
                      })}
                    </p>
                  )}

                  <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-muted-foreground">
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
                    <p className={cn("mt-1 text-foreground/80")}>
                      {t("history.reason")}: {event.reason}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
