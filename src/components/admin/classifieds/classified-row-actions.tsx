"use client";

import { useState, useTransition } from "react";
import type { ClassifiedStatus } from "@prisma/client";
import {
  ChevronDown,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  deleteClassifiedAction,
  updateClassifiedStatusAction,
} from "@/app/actions/classified.action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { routes } from "@/config/routes";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const QUICK_STATUS_OPTIONS = ["LIVE", "DRAFT"] as const;

type FeedbackCode =
  | ""
  | "STATUS_UPDATED"
  | "SOLD_NOT_DELETABLE"
  | "HAS_RESERVATIONS"
  | "ACTIVE_RESERVATIONS"
  | "SOLD_LOCKED"
  | "CONFLICT"
  | "FORBIDDEN"
  | "ERROR";

interface ClassifiedRowActionsProps {
  id: number;
  status: ClassifiedStatus;
  /** Reservas PENDING/CONFIRMED del vehículo. */
  activeReservations: number;
  /** Reservas COMPLETED que respaldan una venta cerrada. */
  completedReservations: number;
}

export function ClassifiedRowActions({
  id,
  status,
  activeReservations,
  completedReservations,
}: ClassifiedRowActionsProps) {
  const t = useTranslations("Admin.classifieds");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<FeedbackCode>("");
  const [pendingKind, setPendingKind] = useState<
    "status" | "delete" | null
  >(null);
  const [pendingStatus, setPendingStatus] = useState<ClassifiedStatus | null>(
    null,
  );
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isSold = status === "SOLD";

  const statusLabel = (value: ClassifiedStatus) => {
    switch (value) {
      case "LIVE":
        return t("filters.live");
      case "DRAFT":
        return t("filters.draft");
      case "SOLD":
        return t("filters.sold");
    }
  };

  const blockReason = (value: ClassifiedStatus): string | null => {
    if (value === status) return null;

    if (value === "SOLD" && activeReservations > 0) {
      return t("actions.activeReservations");
    }

    if (isSold && completedReservations > 0) {
      return t("actions.soldLockedCompleted");
    }

    return null;
  };

  const feedbackMessage = (code: FeedbackCode): string => {
    switch (code) {
      case "STATUS_UPDATED":
        return t("actions.statusUpdated");
      case "SOLD_NOT_DELETABLE":
        return t("actions.soldDeleteBlocked");
      case "HAS_RESERVATIONS":
        return t("actions.hasReservations");
      case "ACTIVE_RESERVATIONS":
        return t("actions.activeReservations");
      case "SOLD_LOCKED":
        return t("actions.soldLockedCompleted");
      case "CONFLICT":
        return t("table.actionError");
      case "FORBIDDEN":
        return t("table.forbiddenError");
      case "ERROR":
      default:
        return t("table.actionError");
    }
  };

  const changeStatus = (next: ClassifiedStatus) => {
    if (next === status || isPending || blockReason(next) !== null) return;

    setFeedback("");
    setPendingKind("status");
    setPendingStatus(next);

    const formData = new FormData();
    formData.append("id", String(id));
    formData.append("status", next);

    startTransition(async () => {
      const result = await updateClassifiedStatusAction(formData);

      setPendingKind(null);
      setPendingStatus(null);

      if (!result.success) {
        switch (result.message) {
          case "ACTIVE_RESERVATIONS":
            setFeedback("ACTIVE_RESERVATIONS");
            break;
          case "SOLD_LOCKED":
            setFeedback("SOLD_LOCKED");
            break;
          case "CONFLICT":
            setFeedback("CONFLICT");
            break;
          case "FORBIDDEN":
            setFeedback("FORBIDDEN");
            break;
          default:
            setFeedback("ERROR");
        }
        return;
      }

      setFeedback("STATUS_UPDATED");
      router.refresh();
    });
  };

  const remove = () => {
    if (isSold || isPending) return;

    setFeedback("");
    setPendingKind("delete");

    const formData = new FormData();
    formData.append("id", String(id));

    startTransition(async () => {
      const result = await deleteClassifiedAction(formData);

      setPendingKind(null);
      setDeleteOpen(false);

      if (!result.success) {
        switch (result.message) {
          case "SOLD_NOT_DELETABLE":
            setFeedback("SOLD_NOT_DELETABLE");
            break;
          case "HAS_RESERVATIONS":
            setFeedback("HAS_RESERVATIONS");
            break;
          case "FORBIDDEN":
            setFeedback("FORBIDDEN");
            break;
          default:
            setFeedback("ERROR");
        }
        return;
      }

      router.refresh();
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div aria-busy={isPending} className="flex items-center justify-end gap-1">
        {QUICK_STATUS_OPTIONS.map((value) => {
          const isCurrent = value === status;
          const reason = blockReason(value);

          return (
            <Button
              key={value}
              type="button"
              size="xs"
              variant={isCurrent ? "default" : "outline"}
              aria-pressed={isCurrent}
              aria-current={isCurrent ? "true" : undefined}
              disabled={isPending || isCurrent || reason !== null}
              title={reason ?? undefined}
              className={cn(
                isCurrent
                  ? "font-semibold shadow-sm ring-2 ring-ring/40"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
              onClick={() => changeStatus(value)}
            >
              {pendingKind === "status" && pendingStatus === value ? (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                statusLabel(value)
              )}
            </Button>
          );
        })}

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                className="gap-1.5 border-border"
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

          <DropdownMenuContent align="end" className="min-w-52">
            {(() => {
              const isCurrent = status === "SOLD";
              const reason = blockReason("SOLD");

              return (
                <DropdownMenuItem
                  disabled={isPending || isCurrent || reason !== null}
                  title={reason ?? undefined}
                  onClick={() => changeStatus("SOLD")}
                >
                  {pendingKind === "status" && pendingStatus === "SOLD" ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  {statusLabel("SOLD")}
                  {isCurrent && (
                    <span className="ml-auto text-[11px] text-muted-foreground">
                      {t("actions.current")}
                    </span>
                  )}
                </DropdownMenuItem>
              );
            })()}

            <DropdownMenuSeparator />

            <DropdownMenuItem
              disabled={isSold}
              title={isSold ? t("actions.soldEditBlocked") : undefined}
              render={<Link href={routes.admin.editClassified(id)} />}
            >
              <Pencil className="size-4" aria-hidden="true" />
              {t("actions.edit")}
            </DropdownMenuItem>

            <DropdownMenuItem
              disabled={isSold || isPending}
              title={isSold ? t("actions.soldDeleteBlocked") : undefined}
              className="text-destructive focus:text-destructive"
              onClick={() => {
                setFeedback("");
                setDeleteOpen(true);
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {t("actions.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {isPending ? (
        <p
          role="status"
          aria-live="polite"
          className="flex items-center gap-1 text-xs text-muted-foreground"
        >
          <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
          {t("actions.saving")}
        </p>
      ) : feedback !== "" ? (
        <p
          role={feedback === "STATUS_UPDATED" ? "status" : "alert"}
          aria-live={feedback === "STATUS_UPDATED" ? "polite" : "assertive"}
          className={
            feedback === "STATUS_UPDATED"
              ? "text-xs text-muted-foreground"
              : "text-xs text-destructive"
          }
        >
          {feedbackMessage(feedback)}
        </p>
      ) : null}

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setDeleteOpen(false);
          }
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("actions.deleteDialogTitle")}</DialogTitle>
            <DialogDescription>{t("actions.confirmDelete")}</DialogDescription>
          </DialogHeader>
          <DialogFooter showCloseButton={false}>
            <DialogClose render={<Button type="button" variant="outline" />}>
              {t("actions.dismiss")}
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={remove}
              className="gap-1.5"
            >
              {pendingKind === "delete" && (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {t("actions.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}