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
                ? "border-mv-cyan bg-mv-cyan text-mv-black shadow-xs"
                : isComplete
                  ? "border-inventory-border bg-mv-cyan-lighter/40 text-inventory-foreground dark:bg-mv-cyan-dark/20"
                  : "border-inventory-border bg-inventory text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                isActive
                  ? "border-mv-black/20 bg-mv-black/10 text-mv-black"
                  : isComplete
                    ? "border-mv-cyan-dark/40 bg-mv-cyan/20 text-mv-cyan-dark dark:border-mv-cyan/40 dark:bg-mv-cyan/15 dark:text-mv-cyan"
                    : "border-inventory-border bg-mv-white-dark text-muted-foreground dark:bg-mv-black-light",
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
