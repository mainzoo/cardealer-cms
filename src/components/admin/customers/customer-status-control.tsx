"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import type { CustomerStatus } from "@prisma/client";
import { useTranslations } from "next-intl";
import {
  updateCustomerStatusAction,
  type CustomerStatusMessageCode,
} from "@/app/actions/customer-status.action";
import { useRouter } from "@/i18n/navigation";

const STATUS_VALUES = [
  "INTERESTED",
  "CONTACTED",
  "PURCHASED",
  "COLD",
] as const satisfies readonly CustomerStatus[];

interface CustomerStatusControlProps {
  id: number;
  name: string;
  status: CustomerStatus;
}

export function CustomerStatusControl({
  id,
  name,
  status,
}: CustomerStatusControlProps) {
  const t = useTranslations("Admin.customers");
  const router = useRouter();
  const [selected, setSelected] = useState<CustomerStatus>(status);
  const [lastStatus, setLastStatus] = useState<CustomerStatus>(status);
  const [feedback, setFeedback] =
    useState<CustomerStatusMessageCode | null>(null);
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
      case "INVALID_INPUT":
        return t("statusControl.errors.INVALID_INPUT");
      case "NOT_FOUND":
        return t("statusControl.errors.NOT_FOUND");
      case "ERROR":
        return t("statusControl.errors.ERROR");
    }
  };

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = STATUS_VALUES.find((value) => value === event.target.value);

    if (next === undefined || next === selected) return;

    const previous = selected;

    setSelected(next);
    setFeedback(null);

    const formData = new FormData();
    formData.append("id", String(id));
    formData.append("status", next);

    startTransition(async () => {
      const result = await updateCustomerStatusAction(formData);

      if (!result.success) {
        setSelected(previous);
        setFeedback(result.message);
        return;
      }

      setFeedback("SUCCESS");
      router.refresh();
    });
  };

  const isSuccess = feedback === "SUCCESS";

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <select
        value={selected}
        onChange={handleChange}
        disabled={isPending}
        aria-label={`${t("statusControl.label")}: ${name}`}
        aria-busy={isPending}
        className="h-8 w-full min-w-28 rounded-lg border border-input bg-transparent px-2 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
      >
        {STATUS_VALUES.map((value) => (
          <option key={value} value={value}>
            {statusLabels[value]}
          </option>
        ))}
      </select>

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
