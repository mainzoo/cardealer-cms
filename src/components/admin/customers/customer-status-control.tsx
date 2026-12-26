"use client";

import { useState, useTransition } from "react";
import type { CustomerStatus } from "@prisma/client";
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
 * Estados de agenda asignables manualmente. No representan ventas ni reservas.
 */
const MANUAL_STATUS_VALUES = [
  "ACTIVE",
  "INACTIVE",
] as const satisfies readonly CustomerStatus[];

interface CustomerStatusControlProps {
  id: number;
  name: string;
  status: CustomerStatus;
  /** Reservas abiertas visibles (el servidor confirma el total real). */
  activeReservations: number;
}

export function CustomerStatusControl({
  id,
  name,
  status,
  activeReservations,
}: CustomerStatusControlProps) {
  const t = useTranslations("Admin.customers");
  const router = useRouter();
  const [selected, setSelected] = useState<CustomerStatus>(status);
  const [lastStatus, setLastStatus] = useState<CustomerStatus>(status);
  const [feedback, setFeedback] =
    useState<CustomerStatusMessageCode | null>(null);
  const [pendingStatus, setPendingStatus] = useState<CustomerStatus | null>(
    null,
  );
  const [cancelledReservations, setCancelledReservations] = useState<
    number | null
  >(null);
  const [isPending, startTransition] = useTransition();

  // Mantiene el control sincronizado cuando el servidor refresca la fila.
  if (status !== lastStatus) {
    setLastStatus(status);
    setSelected(status);
  }

  const statusLabels: Record<CustomerStatus, string> = {
    ACTIVE: t("filters.ACTIVE"),
    INACTIVE: t("filters.INACTIVE"),
  };

  const feedbackMessage = (code: CustomerStatusMessageCode): string => {
    switch (code) {
      case "SUCCESS":
        return cancelledReservations === null
          ? t("statusControl.updated")
          : t("statusControl.deactivated", {
              count: cancelledReservations,
            });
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
      case "SOLD_RESERVATION_CONFLICT":
        return t("statusControl.errors.SOLD_RESERVATION_CONFLICT");
      case "ERROR":
        return t("statusControl.errors.ERROR");
    }
  };

  const handleChange = (next: CustomerStatus) => {
    const isReconcile =
      next === "INACTIVE" && next === selected && activeReservations > 0;

    if ((next === selected && !isReconcile) || isPending) return;

    if (
      next === "INACTIVE" &&
      !window.confirm(
        t("statusControl.confirmDeactivate", {
          count: activeReservations,
        }),
      )
    ) {
      return;
    }

    const previous = selected;

    setSelected(next);
    setPendingStatus(next);
    setFeedback(null);
    setCancelledReservations(null);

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

      if (next === "INACTIVE") {
        setCancelledReservations(result.cancelledReservations ?? 0);
      }

      setFeedback("SUCCESS");
      // `router` viene de `@/i18n/navigation`: conserva el prefijo de locale y,
      // al refrescar la ruta actual, mantiene q/status/page/sort de la URL.
      router.refresh();
    });
  };

  const isSuccess = feedback === "SUCCESS";

  return (
    <div className="flex min-w-0 flex-col gap-1">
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
