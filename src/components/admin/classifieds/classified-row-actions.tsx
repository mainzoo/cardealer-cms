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
  const [errorCode, setErrorCode] = useState<
    "" | "SOLD_NOT_DELETABLE" | "ERROR"
  >("");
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
    if (next === status) return;

    setErrorCode("");
    const formData = new FormData();
    formData.append("id", String(id));
    formData.append("status", next);

    startTransition(async () => {
      const result = await updateClassifiedStatusAction(formData);

      if (!result.success) {
        setErrorCode("ERROR");
        return;
      }

      router.refresh();
    });
  };

  const remove = () => {
    if (isSold) return;
    if (!window.confirm(t("actions.confirmDelete"))) return;

    setErrorCode("");
    const formData = new FormData();
    formData.append("id", String(id));

    startTransition(async () => {
      const result = await deleteClassifiedAction(formData);

      if (!result.success) {
        setErrorCode(
          result.message === "SOLD_NOT_DELETABLE"
            ? "SOLD_NOT_DELETABLE"
            : "ERROR",
        );
        return;
      }

      router.refresh();
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center justify-end gap-1">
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
            {statusLabel(value)}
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
          {isPending ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 className="size-3.5" aria-hidden="true" />
          )}
        </Button>
      </div>

      {errorCode && (
        <p role="alert" className="text-xs text-destructive">
          {errorCode === "SOLD_NOT_DELETABLE"
            ? t("actions.soldDeleteBlocked")
            : t("table.actionError")}
        </p>
      )}
    </div>
  );
}
