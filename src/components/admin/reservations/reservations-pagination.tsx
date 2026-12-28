"use client";

import { useCallback, useTransition } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { buildReservationsHref } from "./reservations-query";

interface ReservationsPaginationProps {
  totalPages: number;
}

function readPage(value: string | null): number {
  if (value === null || !/^\d+$/.test(value)) return 1;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function ReservationsPagination({
  totalPages,
}: ReservationsPaginationProps) {
  const t = useTranslations("Admin.reservations");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const safeTotal = Math.max(totalPages, 1);
  const current = Math.min(
    Math.max(readPage(searchParams.get("page")), 1),
    safeTotal,
  );

  const goToPage = useCallback(
    (next: number) => {
      const target = Math.min(Math.max(next, 1), safeTotal);
      const href = buildReservationsHref(
        pathname,
        new URLSearchParams(searchParams.toString()),
        { page: target === 1 ? null : target },
      );

      startTransition(() => {
        router.replace(href, { scroll: false });
      });
    },
    [pathname, router, safeTotal, searchParams],
  );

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
      aria-busy={isPending}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-admin-border bg-admin-surface px-3 py-2 text-admin-foreground"
    >
      <Button
        type="button"
        variant="admin-outline"
        size="sm"
        className="border-admin-border"
        disabled={current <= 1 || isPending}
        onClick={() => goToPage(current - 1)}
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
                disabled={isPending}
                onClick={() => goToPage(candidate)}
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
        disabled={current >= safeTotal || isPending}
        onClick={() => goToPage(current + 1)}
      >
        {t("pagination.next")}
        <ChevronRight className="size-4" aria-hidden="true" />
      </Button>
    </nav>
  );
}
