"use client";

import { useState, useTransition } from "react";
import type { ClassifiedStatus } from "@prisma/client";
import { LoaderCircle, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  deleteClassifiedAction,
  updateClassifiedStatusAction,
} from "@/app/actions/classified.action";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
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
  const [hasError, setHasError] = useState(false);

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

    setHasError(false);
    const formData = new FormData();
    formData.append("id", String(id));
    formData.append("status", next);

    startTransition(async () => {
      const result = await updateClassifiedStatusAction(formData);

      if (!result.success) {
        setHasError(true);
        return;
      }

      router.refresh();
    });
  };

  const remove = () => {
    if (!window.confirm(t("actions.confirmDelete"))) return;

    setHasError(false);
    const formData = new FormData();
    formData.append("id", String(id));

    startTransition(async () => {
      const result = await deleteClassifiedAction(formData);

      if (!result.success) {
        setHasError(true);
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

        <Button
          type="button"
          size="icon-xs"
          variant="destructive"
          disabled={isPending}
          onClick={remove}
          aria-label={t("actions.delete")}
        >
          {isPending ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 className="size-3.5" aria-hidden="true" />
          )}
        </Button>
      </div>

      {hasError && (
        <p role="alert" className="text-xs text-destructive">
          {t("table.actionError")}
        </p>
      )}
    </div>
  );
}
