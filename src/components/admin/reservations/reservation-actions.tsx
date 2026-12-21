"use client";

import { useState, useTransition } from "react";
import type { ReservationStatus } from "@prisma/client";
import {
  Ban,
  BadgeCheck,
  CalendarClock,
  CircleCheck,
  LoaderCircle,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  rescheduleReservationAction,
  updateReservationStatusAction,
  type ReservationMessageCode,
} from "@/app/actions/reservation.action";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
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

const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

type StatusTarget = "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

interface ReservationActionsProps {
  id: number;
  status: ReservationStatus;
  customerName: string;
  scheduledLabel: string;
  /** `scheduledAt` en ISO 8601 (UTC) para precargar la reprogramación. */
  scheduledAtIso: string;
}

export function ReservationActions({
  id,
  status,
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

  const statusActions: {
    target: StatusTarget;
    label: string;
    icon: typeof CircleCheck;
    variant: "default" | "outline" | "destructive";
  }[] = [
    {
      target: "CONFIRMED",
      label: t("actions.confirm"),
      icon: CircleCheck,
      variant: "default",
    },
    {
      target: "COMPLETED",
      label: t("actions.complete"),
      icon: BadgeCheck,
      variant: "outline",
    },
    {
      target: "NO_SHOW",
      label: t("actions.noShow"),
      icon: Ban,
      variant: "outline",
    },
    {
      target: "CANCELLED",
      label: t("actions.cancel"),
      icon: XCircle,
      variant: "destructive",
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <ButtonGroup
        aria-label={t("actions.label", { name: customerName })}
        aria-busy={isPending}
        className="flex-wrap"
      >
        {statusActions.map((action) => {
          const Icon = action.icon;
          const isCurrent = status === action.target;

          return (
            <Button
              key={action.target}
              type="button"
              size="xs"
              variant={action.variant}
              disabled={isPending || isCurrent}
              aria-pressed={isCurrent}
              onClick={() => openStatusDialog(action.target)}
              className="gap-1"
            >
              <Icon className="size-3" aria-hidden="true" />
              {action.label}
            </Button>
          );
        })}

        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={isPending}
          onClick={openRescheduleDialog}
          className="gap-1 border-border"
        >
          <CalendarClock className="size-3" aria-hidden="true" />
          {t("actions.reschedule")}
        </Button>
      </ButtonGroup>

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
        <DialogContent showCloseButton={false}>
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

          {statusTarget !== null && REASON_STATUSES.includes(statusTarget) && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`reservation-reason-${id}`}
                className="text-xs font-medium text-foreground"
              >
                {t("statusDialog.reasonLabel")}
              </label>
              <Input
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
            <DialogClose render={<Button type="button" variant="outline" />}>
              {t("statusDialog.dismiss")}
            </DialogClose>
            <Button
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
        <DialogContent showCloseButton={false}>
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
              className="text-xs font-medium text-foreground"
            >
              {t("rescheduleDialog.scheduledAtLabel")}
            </label>
            <Input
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
              className="text-xs font-medium text-foreground"
            >
              {t("rescheduleDialog.reasonLabel")}
            </label>
            <Input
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
            <DialogClose render={<Button type="button" variant="outline" />}>
              {t("rescheduleDialog.dismiss")}
            </DialogClose>
            <Button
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
