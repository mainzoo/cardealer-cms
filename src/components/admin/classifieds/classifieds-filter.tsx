"use client";

import { parseAsInteger, parseAsString, useQueryState } from "nuqs";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function ClassifiedsFilter() {
  const t = useTranslations("Admin.classifieds");
  const [status, setStatus] = useQueryState(
    "status",
    parseAsString.withDefault("ALL").withOptions({ shallow: false }),
  );
  const [, setPage] = useQueryState(
    "page",
    parseAsInteger.withDefault(1).withOptions({ shallow: false }),
  );

  const options = [
    { value: "ALL", label: t("filters.all") },
    { value: "LIVE", label: t("filters.live") },
    { value: "DRAFT", label: t("filters.draft") },
    { value: "SOLD", label: t("filters.sold") },
  ];

  const handleChange = (value: string) => {
    setStatus(value === "ALL" ? null : value);
    setPage(1);
  };

  return (
    <div
      role="group"
      aria-label={t("filters.label")}
      className="flex flex-wrap items-center gap-1.5"
    >
      {options.map((option) => {
        const isActive = status === option.value;

        return (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={isActive ? "default" : "outline"}
            aria-pressed={isActive}
            className="border-border"
            onClick={() => handleChange(option.value)}
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  );
}
