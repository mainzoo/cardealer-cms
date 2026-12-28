"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { parseAsInteger, useQueryState } from "nuqs";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ClassifiedsPaginationProps {
  totalPages: number;
}

export function ClassifiedsPagination({
  totalPages,
}: ClassifiedsPaginationProps) {
  const t = useTranslations("Admin.classifieds");
  const [page, setPage] = useQueryState(
    "page",
    parseAsInteger.withDefault(1).withOptions({ shallow: false }),
  );

  const safeTotal = Math.max(totalPages, 1);
  const current = Math.min(Math.max(page, 1), safeTotal);

  const visiblePages = Array.from(
    { length: safeTotal },
    (_, index) => index + 1,
  ).filter(
    (candidate) =>
      candidate === 1 ||
      candidate === safeTotal ||
      Math.abs(candidate - current) <= 1,
  );

  return (
    <nav
      aria-label={t("pagination.label")}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-admin-border bg-admin-surface px-3 py-2 text-admin-foreground"
    >
      <Button
        type="button"
        variant="admin-outline"
        size="sm"
        className="border-admin-border"
        disabled={current <= 1}
        onClick={() => setPage(current - 1)}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        {t("pagination.previous")}
      </Button>

      <div className="flex items-center gap-1">
        {visiblePages.map((candidate, index) => {
          const previous = visiblePages[index - 1];
          const showGap = previous !== undefined && candidate - previous > 1;

          return (
            <span key={candidate} className="flex items-center gap-1">
              {showGap && (
                <span aria-hidden="true" className="px-1 text-muted-foreground">
                  …
                </span>
              )}
              <Button
                type="button"
                size="icon-sm"
                variant={candidate === current ? "admin-selected" : "admin-ghost"}
                aria-current={candidate === current ? "page" : undefined}
                aria-label={t("pagination.pageNumber", { page: candidate })}
                className={cn(candidate !== current && "text-muted-foreground")}
                onClick={() => setPage(candidate)}
              >
                {candidate}
              </Button>
            </span>
          );
        })}
      </div>

      <Button
        type="button"
        variant="admin-outline"
        size="sm"
        className="border-admin-border"
        disabled={current >= safeTotal}
        onClick={() => setPage(current + 1)}
      >
        {t("pagination.next")}
        <ChevronRight className="size-4" aria-hidden="true" />
      </Button>
    </nav>
  );
}
