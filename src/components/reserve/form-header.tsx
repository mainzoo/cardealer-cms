"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "cn";

const steps = ["welcome", "date", "details"] as const;

export type ReserveStep = (typeof steps)[number];

export const resolveReserveStep = (value: string | null): ReserveStep =>
  value === "date" || value === "details" ? value : "welcome";

export function FormHeader() {
  const t = useTranslations("Reserve");
  const searchParams = useSearchParams();
  const currentStep = resolveReserveStep(searchParams.get("step"));
  const currentIndex = steps.indexOf(currentStep);

  return (
    <ol aria-label={t("stepsLabel")} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {steps.map((step, index) => {
        const isActive = index === currentIndex;
        const isComplete = index < currentIndex;

        return (
          <li
            key={step}
            aria-current={isActive ? "step" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl border p-3 text-sm font-medium transition-colors",
              isActive
                ? "border-brand-primary bg-brand-primary text-brand-dark shadow-xs"
                : isComplete
                  ? "border-inventory-border bg-brand-primary-lighter/40 text-inventory-foreground dark:bg-brand-primary-dark/20"
                  : "border-inventory-border bg-inventory text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                isActive
                  ? "border-brand-dark/20 bg-brand-dark/10 text-brand-dark"
                  : isComplete
                    ? "border-brand-primary-dark/40 bg-brand-primary/20 text-brand-primary-dark dark:border-brand-primary/40 dark:bg-brand-primary/15 dark:text-brand-primary"
                    : "border-inventory-border bg-brand-light-muted text-muted-foreground dark:bg-brand-dark-soft",
              )}
            >
              {index + 1}
            </span>
            <span className="truncate">{t(`steps.${step}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}
