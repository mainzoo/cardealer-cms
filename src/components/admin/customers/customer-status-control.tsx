"use client";

import { useState, useTransition } from "react";
import type { CustomerStatus, ReservationStatus } from "@prisma/client";
import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  updateCustomerStatusAction,
  type CustomerStatusMessageCode,
} from "@/app/actions/customer-status.action";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * Estados asignables manualmente. `PURCHASED` se excluye a propósito: solo lo
 * escribe el cierre transaccional de una reserva y el servidor rechaza
 * cualquier intento manual.
 */
const MANUAL_STATUS_VALUES = [
  "INTERESTED",
  "CONTACTED",
  "COLD",
] as const satisfies readonly CustomerStatus[];

interface CustomerStatusControlProps {
  id: number;
  name: string;
  status: CustomerStatus;
  /** Reserva PENDING/CONFIRMED vigente, si existe. */
  activeReservationStatus: ReservationStatus | null;
}

export function CustomerStatusControl({
  id,
  name,
  status,
  activeReservationStatus,
}: CustomerStatusControlProps) {
  const t = useTranslations("Admin.customers");
  const tReservations = useTranslations("Admin.reservations");
  const router = useRouter();
  const [selected, setSelected] = useState<CustomerStatus>(status);
  const [lastStatus, setLastStatus] = useState<CustomerStatus>(status);
  const [feedback, setFeedback] =
    useState<CustomerStatusMessageCode | null>(null);
  const [pendingStatus, setPendingStatus] = useState<CustomerStatus | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  // Mantiene el control sincronizado cuando el servidor refresca la fila.
  if (status !== lastStatus) {
    setLastStatus(status);
    setSelected(status);
  }

  const statusLabels: Record<CustomerStatus, string> = {
    INTERESTED: t("filters.INTERESTED"),
    CONTACTED: t("filters.CONTACTED"),
    PURCHASED: t("filters.PURCHASED"),
    COLD: t("filters.COLD"),
  };

  const feedbackMessage = (code: CustomerStatusMessageCode): string => {
    switch (code) {
      case "SUCCESS":
        return t("statusControl.updated");
      case "UNAUTHORIZED":
        return t("statusControl.errors.UNAUTHORIZED");
      case "FORBIDDEN":
        return t("statusControl.errors.FORBIDDEN");
      case "INVALID_INPUT":
        return t("statusControl.errors.INVALID_INPUT");
      case "NOT_FOUND":
        return t("statusControl.errors.NOT_FOUND");
      case "CONFLICT":
        return t("statusControl.errors.CONFLICT");
      case "MANUAL_PURCHASED_BLOCKED":
        return t("statusControl.errors.MANUAL_PURCHASED_BLOCKED");
      case "PURCHASED_LOCKED":
        return t("statusControl.errors.PURCHASED_LOCKED");
      case "ERROR":
        return t("statusControl.errors.ERROR");
    }
  };

  const handleChange = (next: CustomerStatus) => {
    if (next === selected || isPending) return;

    const previous = selected;

    setSelected(next);
    setPendingStatus(next);
    setFeedback(null);

    const formData = new FormData();
    formData.append("id", String(id));
    formData.append("status", next);

    startTransition(async () => {
      const result = await updateCustomerStatusAction(formData);

      setPendingStatus(null);

      if (!result.success) {
        // Reversión optimista: el servidor no confirmó el cambio (incluye
        // CONFLICT por concurrencia), así que la píldora vuelve al estado real
        // conocido y se anuncia el error con `role="alert"`.
        setSelected(previous);
        setFeedback(result.message);
        return;
      }

      setFeedback("SUCCESS");
      // `router` viene de `@/i18n/navigation`: conserva el prefijo de locale y,
      // al refrescar la ruta actual, mantiene q/status/page/sort de la URL.
      router.refresh();
    });
  };

  const isSuccess = feedback === "SUCCESS";
  const isPurchased = status === "PURCHASED";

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

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {isPurchased ? (
        <p
          className="inline-flex w-fit items-center gap-1.5 rounded-full border border-transparent bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary"
          title={t("statusControl.purchasedManaged")}
        >
          {statusLabels.PURCHASED}
          <span className="text-[11px] font-normal text-muted-foreground">
            · {t("statusControl.purchasedManaged")}
          </span>
        </p>
      ) : (
        <div
          role="group"
          aria-label={`${t("statusControl.label")}: ${name}`}
          aria-busy={isPending}
          className="flex flex-wrap items-center gap-1"
        >
          {MANUAL_STATUS_VALUES.map((value) => {
            const isActive = value === selected;

            return (
              <Button
                key={value}
                type="button"
                size="xs"
                variant={isActive ? "default" : "outline"}
                disabled={isPending}
                aria-current={isActive ? "true" : undefined}
                aria-pressed={isActive}
                aria-label={statusLabels[value]}
                className={cn(
                  isActive
                    ? "font-semibold shadow-sm ring-2 ring-ring/40"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
                onClick={() => handleChange(value)}
              >
                {pendingStatus === value ? (
                  <LoaderCircle
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  statusLabels[value]
                )}
              </Button>
            );
          })}
        </div>
      )}

      {activeReservationStatus !== null && (
        <p
          aria-label={t("statusControl.activeReservationLabel")}
          className="text-[11px] text-muted-foreground"
        >
          {isPurchased
            ? t("statusControl.repeatReservation", {
                status: reservationStatusLabel(activeReservationStatus),
              })
            : t("statusControl.newReservation", {
                status: reservationStatusLabel(activeReservationStatus),
              })}
        </p>
      )}

      {isPending ? (
        <p
          role="status"
          aria-live="polite"
          className="text-[11px] text-muted-foreground"
        >
          {t("statusControl.updating")}
        </p>
      ) : feedback !== null ? (
        <p
          role={isSuccess ? "status" : "alert"}
          aria-live={isSuccess ? "polite" : "assertive"}
          className={
            isSuccess
              ? "text-[11px] text-muted-foreground"
              : "text-[11px] text-destructive"
          }
        >
          {feedbackMessage(feedback)}
        </p>
      ) : null}
    </div>
  );
}
