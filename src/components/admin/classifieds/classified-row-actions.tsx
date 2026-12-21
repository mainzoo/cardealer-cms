"use client";

import { useState, useTransition } from "react";
import type { ClassifiedStatus } from "@prisma/client";
import { LoaderCircle, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  deleteClassifiedAction,
  updateClassifiedStatusAction,
} from "@/app/actions/classified.action";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS = ["LIVE", "DRAFT", "SOLD"] as const;

interface ClassifiedRowActionsProps {
  id: number;
  status: ClassifiedStatus;
}

export function ClassifiedRowActions({
  id,
  status,
}: ClassifiedRowActionsProps) {
  const t = useTranslations("Admin.classifieds");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<
    | ""
    | "STATUS_UPDATED"
    | "SOLD_NOT_DELETABLE"
    | "HAS_RESERVATIONS"
    | "ACTIVE_RESERVATIONS"
    | "FORBIDDEN"
    | "ERROR"
  >("");
  const [pendingKind, setPendingKind] = useState<"status" | "delete" | null>(
    null,
  );
  const [pendingStatus, setPendingStatus] = useState<ClassifiedStatus | null>(
    null,
  );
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

  const changeStatus = (next: ClassifiedStatus) => {
    if (next === status || isPending) return;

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
        setFeedback(
          result.message === "FORBIDDEN"
            ? "FORBIDDEN"
            : result.message === "ACTIVE_RESERVATIONS"
              ? "ACTIVE_RESERVATIONS"
              : "ERROR",
        );
        return;
      }

      setFeedback("STATUS_UPDATED");
      router.refresh();
    });
  };

  const remove = () => {
    if (isSold || isPending) return;
    if (!window.confirm(t("actions.confirmDelete"))) return;

    setFeedback("");
    setPendingKind("delete");
    const formData = new FormData();
    formData.append("id", String(id));

    startTransition(async () => {
      const result = await deleteClassifiedAction(formData);

      setPendingKind(null);

      if (!result.success) {
        setFeedback(
          result.message === "SOLD_NOT_DELETABLE"
            ? "SOLD_NOT_DELETABLE"
            : result.message === "HAS_RESERVATIONS"
              ? "HAS_RESERVATIONS"
              : result.message === "FORBIDDEN"
                ? "FORBIDDEN"
                : "ERROR",
        );
        return;
      }

      router.refresh();
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div
        className="flex items-center justify-end gap-1"
        aria-busy={isPending}
      >
        {STATUS_OPTIONS.map((value) => (
          <Button
            key={value}
            type="button"
            size="xs"
            variant={value === status ? "default" : "outline"}
            disabled={isPending}
            aria-current={value === status ? "true" : undefined}
            aria-pressed={value === status}
            className={cn(
              value === status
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
        ))}

        {isSold ? (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            disabled
            className="text-muted-foreground"
            aria-label={t("actions.soldEditBlocked")}
            title={t("actions.soldEditBlocked")}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            className="text-muted-foreground hover:text-foreground"
            aria-label={t("actions.edit")}
            title={t("actions.edit")}
            nativeButton={false}
            render={<Link href={routes.admin.editClassified(id)} />}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </Button>
        )}

        <Button
          type="button"
          size="icon-xs"
          variant="destructive"
          disabled={isPending || isSold}
          onClick={remove}
          title={isSold ? t("actions.soldDeleteBlocked") : undefined}
          aria-label={
            isSold ? t("actions.soldDeleteBlocked") : t("actions.delete")
          }
        >
          {pendingKind === "delete" ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 className="size-3.5" aria-hidden="true" />
          )}
        </Button>
      </div>

      {feedback !== "" && (
        <p
          role={feedback === "STATUS_UPDATED" ? "status" : "alert"}
          aria-live={feedback === "STATUS_UPDATED" ? "polite" : "assertive"}
          className={
            feedback === "STATUS_UPDATED"
              ? "text-xs text-muted-foreground"
              : "text-xs text-destructive"
          }
        >
          {feedback === "STATUS_UPDATED"
            ? t("actions.statusUpdated")
            : feedback === "SOLD_NOT_DELETABLE"
              ? t("actions.soldDeleteBlocked")
              : feedback === "HAS_RESERVATIONS"
                ? t("actions.hasReservations")
                : feedback === "ACTIVE_RESERVATIONS"
                  ? t("actions.activeReservations")
                  : feedback === "FORBIDDEN"
                    ? t("table.forbiddenError")
                    : t("table.actionError")}
        </p>
      )}
    </div>
  );
}
