"use client";

import { useState, useTransition } from "react";
import type { CustomerStatus, ReservationStatus } from "@prisma/client";
import {
  Ban,
  BadgeCheck,
  CalendarClock,
  ChevronDown,
  CircleCheck,
  LoaderCircle,
  MoreHorizontal,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  rescheduleReservationAction,
  updateReservationStatusAction,
  type ReservationMessageCode,
} from "@/app/actions/reservation.action";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";

/** Estados que aceptan un motivo opcional en el diálogo de confirmación. */
const REASON_STATUSES: readonly ReservationStatus[] = [
  "CANCELLED",
  "NO_SHOW",
];

const TERMINAL_STATUSES: readonly ReservationStatus[] = [
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
];

const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

type StatusTarget = "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

interface ReservationActionsProps {
  id: number;
  status: ReservationStatus;
  customerStatus: CustomerStatus;
  customerName: string;
  scheduledLabel: string;
  /** `scheduledAt` en ISO 8601 (UTC) para precargar la reprogramación. */
  scheduledAtIso: string;
}

export function ReservationActions({
  id,
  status,
  customerStatus,
  customerName,
  scheduledLabel,
  scheduledAtIso,
}: ReservationActionsProps) {
  const t = useTranslations("Admin.reservations");
  const router = useRouter();
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [newScheduledAt, setNewScheduledAt] = useState(() =>
    new Date(scheduledAtIso).toISOString().slice(0, 16),
  );
  const [feedback, setFeedback] = useState<ReservationMessageCode | null>(null);
  const [isPending, startTransition] = useTransition();

  const feedbackMessage = (code: ReservationMessageCode): string => {
    switch (code) {
      case "SUCCESS":
        return t("feedback.SUCCESS");
      case "UNAUTHORIZED":
        return t("feedback.UNAUTHORIZED");
      case "FORBIDDEN":
        return t("feedback.FORBIDDEN");
      case "INVALID_INPUT":
        return t("feedback.INVALID_INPUT");
      case "NOT_FOUND":
        return t("feedback.NOT_FOUND");
      case "CONFLICT":
        return t("feedback.CONFLICT");
      case "CLASSIFIED_ALREADY_SOLD":
        return t("feedback.CLASSIFIED_ALREADY_SOLD");
      case "CUSTOMER_INACTIVE":
        return t("feedback.CUSTOMER_INACTIVE");
      case "RESERVATION_TERMINAL":
        return t("feedback.RESERVATION_TERMINAL");
      case "ERROR":
        return t("feedback.ERROR");
    }
  };

  const openStatusDialog = (target: StatusTarget) => {
    setReason("");
    setFeedback(null);
    setStatusTarget(target);
  };

  const openRescheduleDialog = () => {
    setReason("");
    setFeedback(null);
    setNewScheduledAt(new Date(scheduledAtIso).toISOString().slice(0, 16));
    setRescheduleOpen(true);
  };

  const submitStatus = () => {
    if (statusTarget === null || isPending) return;

    const formData = new FormData();
    formData.append("id", String(id));
    formData.append("status", statusTarget);

    if (REASON_STATUSES.includes(statusTarget) && reason.trim() !== "") {
      formData.append("reason", reason.trim());
    }

    startTransition(async () => {
      const result = await updateReservationStatusAction(formData);

      if (!result.success) {
        setFeedback(result.message);
        return;
      }

      setStatusTarget(null);
      setFeedback("SUCCESS");
      router.refresh();
    });
  };

  const submitReschedule = () => {
    if (isPending) return;

    if (!LOCAL_DATE_TIME_PATTERN.test(newScheduledAt)) {
      setFeedback("INVALID_INPUT");
      return;
    }

    const formData = new FormData();
    formData.append("id", String(id));
    formData.append("scheduledAt", newScheduledAt);

    if (reason.trim() !== "") {
      formData.append("reason", reason.trim());
    }

    startTransition(async () => {
      const result = await rescheduleReservationAction(formData);

      if (!result.success) {
        setFeedback(result.message);
        return;
      }

      setRescheduleOpen(false);
      setFeedback("SUCCESS");
      router.refresh();
    });
  };

  interface StatusActionItem {
    target: StatusTarget;
    label: string;
    icon: typeof CircleCheck;
    destructive?: boolean;
    disabled?: boolean;
  }

  const isTerminal = TERMINAL_STATUSES.includes(status);
  const isCustomerInactive = customerStatus === "INACTIVE";

  const confirmActions: StatusActionItem[] = [
    {
      target: "CONFIRMED",
      label: t("actions.confirm"),
      icon: CircleCheck,
      disabled: isTerminal || isCustomerInactive,
    },
    {
      target: "COMPLETED",
      label: t("actions.complete"),
      icon: BadgeCheck,
      disabled: isTerminal,
    },
  ];

  const noShowAction: StatusActionItem = {
    target: "NO_SHOW",
    label: t("actions.noShow"),
    icon: Ban,
    disabled: isTerminal,
  };

  const cancelAction: StatusActionItem = {
    target: "CANCELLED",
    label: t("actions.cancel"),
    icon: XCircle,
    destructive: true,
    disabled: isTerminal,
  };

  const renderStatusItem = (action: StatusActionItem) => {
    const Icon = action.icon;
    const isCurrent = status === action.target;

    return (
      <DropdownMenuItem
        key={action.target}
        disabled={isPending || isCurrent || action.disabled === true}
        onClick={() => openStatusDialog(action.target)}
        className={
          action.destructive === true
            ? "text-destructive focus:text-destructive"
            : undefined
        }
      >
        <Icon className="size-4" aria-hidden="true" />
        {action.label}
        {isCurrent && (
          <span className="ml-auto text-[11px] text-muted-foreground">
            {t("actions.current")}
          </span>
        )}
      </DropdownMenuItem>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div aria-busy={isPending} className="flex items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                size="sm"
                variant="admin-outline"
                disabled={isPending}
                aria-label={t("actions.label", { name: customerName })}
                className="gap-1.5 border-admin-border"
              />
            }
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
            {t("actions.menuLabel")}
            <ChevronDown
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
          </DropdownMenuTrigger>

          <DropdownMenuContent tone="admin" align="start" className="min-w-52">
            {confirmActions.map(renderStatusItem)}

            <DropdownMenuItem
              disabled={isPending || isTerminal || isCustomerInactive}
              onClick={openRescheduleDialog}
            >
              <CalendarClock className="size-4" aria-hidden="true" />
              {t("actions.reschedule")}
            </DropdownMenuItem>

            {renderStatusItem(noShowAction)}
            <DropdownMenuSeparator />
            {renderStatusItem(cancelAction)}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {isTerminal ? (
        <p className="text-[11px] text-muted-foreground">
          {t("actions.terminalLocked")}
        </p>
      ) : isCustomerInactive ? (
        <p className="text-[11px] text-muted-foreground">
          {t("actions.inactiveCustomer")}
        </p>
      ) : null}

      {isPending ? (
        <p
          role="status"
          aria-live="polite"
          className="flex items-center gap-1 text-[11px] text-muted-foreground"
        >
          <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
          {t("actions.saving")}
        </p>
      ) : feedback !== null ? (
        <p
          role={feedback === "SUCCESS" ? "status" : "alert"}
          aria-live={feedback === "SUCCESS" ? "polite" : "assertive"}
          className={
            feedback === "SUCCESS"
              ? "text-[11px] text-muted-foreground"
              : "text-[11px] text-destructive"
          }
        >
          {feedbackMessage(feedback)}
        </p>
      ) : null}

      <Dialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setStatusTarget(null);
            setFeedback(null);
          }
        }}
      >
        <DialogContent tone="admin" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("statusDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("statusDialog.description", {
                name: customerName,
                status:
                  statusTarget === null ? "" : t(`statuses.${statusTarget}`),
                scheduled: scheduledLabel,
              })}
            </DialogDescription>
          </DialogHeader>

          {statusTarget === "COMPLETED" && (
            <p className="rounded-md border border-admin-border bg-admin-hover-soft/40 p-2 text-xs text-muted-foreground">
              {t("statusDialog.completeWarning")}
            </p>
          )}

          {statusTarget !== null && REASON_STATUSES.includes(statusTarget) && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`reservation-reason-${id}`}
                className="text-xs font-medium text-admin-foreground"
              >
                {t("statusDialog.reasonLabel")}
              </label>
              <Input tone="admin"
                id={`reservation-reason-${id}`}
                value={reason}
                maxLength={500}
                onChange={(event) => setReason(event.target.value)}
                placeholder={t("statusDialog.reasonPlaceholder")}
              />
              <p className="text-[11px] text-muted-foreground">
                {t("statusDialog.reasonHint")}
              </p>
            </div>
          )}

          {feedback !== null && feedback !== "SUCCESS" && (
            <p role="alert" className="text-xs text-destructive">
              {feedbackMessage(feedback)}
            </p>
          )}

          <DialogFooter showCloseButton={false}>
            <DialogClose render={<Button type="button" variant="admin-outline" />}>
              {t("statusDialog.dismiss")}
            </DialogClose>
            <Button variant="admin"
              type="button"
              disabled={isPending}
              onClick={submitStatus}
              className="gap-1.5"
            >
              {isPending && (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {t("statusDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={rescheduleOpen}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setRescheduleOpen(false);
            setFeedback(null);
          }
        }}
      >
        <DialogContent tone="admin" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("rescheduleDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("rescheduleDialog.description", {
                name: customerName,
                scheduled: scheduledLabel,
              })}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`reservation-scheduled-${id}`}
              className="text-xs font-medium text-admin-foreground"
            >
              {t("rescheduleDialog.scheduledAtLabel")}
            </label>
            <Input tone="admin"
              id={`reservation-scheduled-${id}`}
              type="datetime-local"
              value={newScheduledAt}
              onChange={(event) => setNewScheduledAt(event.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              {t("rescheduleDialog.utcHint")}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`reservation-reschedule-reason-${id}`}
              className="text-xs font-medium text-admin-foreground"
            >
              {t("rescheduleDialog.reasonLabel")}
            </label>
            <Input tone="admin"
              id={`reservation-reschedule-reason-${id}`}
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t("rescheduleDialog.reasonPlaceholder")}
            />
          </div>

          {feedback !== null && feedback !== "SUCCESS" && (
            <p role="alert" className="text-xs text-destructive">
              {feedbackMessage(feedback)}
            </p>
          )}

          <DialogFooter showCloseButton={false}>
            <DialogClose render={<Button type="button" variant="admin-outline" />}>
              {t("rescheduleDialog.dismiss")}
            </DialogClose>
            <Button variant="admin"
              type="button"
              disabled={isPending}
              onClick={submitReschedule}
              className="gap-1.5"
            >
              {isPending && (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {t("rescheduleDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
