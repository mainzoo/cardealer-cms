"use client";

import { useState, useTransition } from "react";
import type { CustomerStatus } from "@prisma/client";
import {
  Ban,
  ChevronDown,
  CircleCheck,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  updateCustomerStatusAction,
  type CustomerStatusMessageCode,
} from "@/app/actions/customer-status.action";
import { EditCustomerDialog } from "@/components/admin/customers/edit-customer-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "@/i18n/navigation";

/**
 * Estados de agenda asignables manualmente. No representan ventas ni reservas.
 */
const MANUAL_STATUS_VALUES = [
  "ACTIVE",
  "INACTIVE",
] as const satisfies readonly CustomerStatus[];

const statusIcon: Record<CustomerStatus, typeof CircleCheck> = {
  ACTIVE: CircleCheck,
  INACTIVE: Ban,
};

interface CustomerStatusControlProps {
  id: number;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: CustomerStatus;
  /** Reservas abiertas visibles (el servidor confirma el total real). */
  activeReservations: number;
}

export function CustomerStatusControl({
  id,
  name,
  firstName,
  lastName,
  email,
  phone,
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
  const [editOpen, setEditOpen] = useState(false);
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
        // CONFLICT por concurrencia), así que el control vuelve al estado real
        // conocido y se anuncia el error con `role="alert"`.
        setSelected(previous);
        setFeedback(result.message);
        return;
      }

      if (next === "INACTIVE") {
        setCancelledReservations(result.cancelledReservations ?? 0);
      }

      setFeedback("SUCCESS");
      // Conserva el prefijo de locale y los query params de la URL actual.
      router.refresh();
    });
  };

  const isSuccess = feedback === "SUCCESS";

  return (
    <div className="flex min-w-0 flex-col items-end gap-1">
      <div aria-busy={isPending}>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                size="sm"
                variant="admin-outline"
                disabled={isPending}
                aria-label={t("statusControl.actionsLabel", { name })}
                className="gap-1.5 border-admin-border"
              />
            }
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
            {t("statusControl.menuLabel")}
            <ChevronDown
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
          </DropdownMenuTrigger>

          <DropdownMenuContent tone="admin" align="end" className="z-50 min-w-56">
            <DropdownMenuItem onClick={() => setEditOpen(true)}>
              <Pencil className="size-4" aria-hidden="true" />
              {t("statusControl.editCustomer")}
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {MANUAL_STATUS_VALUES.map((value) => {
              const isCurrent = value === selected;
              const canReconcile =
                isCurrent && value === "INACTIVE" && activeReservations > 0;
              const Icon = statusIcon[value];
              const isDisabled = isPending || (isCurrent && !canReconcile);

              return (
                <DropdownMenuItem
                  key={value}
                  disabled={isDisabled}
                  aria-current={isCurrent ? "true" : undefined}
                  onClick={() => handleChange(value)}
                >
                  {pendingStatus === value ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Icon className="size-4" aria-hidden="true" />
                  )}
                  {statusLabels[value]}
                  {isCurrent && (
                    <span className="ml-auto text-[11px] text-muted-foreground">
                      {t("statusControl.current")}
                      {canReconcile
                        ? ` · ${t("statusControl.reconcile")}`
                        : ""}
                    </span>
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {editOpen && (
        <EditCustomerDialog
          open
          onOpenChange={setEditOpen}
          customer={{ id, firstName, lastName, email, phone }}
        />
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
