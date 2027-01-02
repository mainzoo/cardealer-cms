"use client";

import { useTransition } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Tamaño fijo de página para todas las tablas administrativas. */
export const ADMIN_TABLE_PAGE_SIZE = 10;

type PageToken = number | "ellipsis";

/**
 * Ventana acotada alrededor de la página actual: primera, última y vecinas.
 * No recorre `totalPages`, por lo que el coste es constante.
 */
export function buildAdminPageWindow(
  current: number,
  totalPages: number,
): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages, current]);

  if (current > 1) pages.add(current - 1);
  if (current < totalPages) pages.add(current + 1);

  if (current <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  } else if (current >= totalPages - 2) {
    pages.add(totalPages - 1);
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  }

  const sorted = [...pages]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);

  const tokens: PageToken[] = [];

  sorted.forEach((page, index) => {
    const previous = sorted[index - 1];

    if (previous !== undefined && page - previous > 1) {
      tokens.push("ellipsis");
    }

    tokens.push(page);
  });

  return tokens;
}

interface AdminTablePaginationProps {
  /** Namespace i18n con `label`, `previous`, `next`, `pageNumber` y `range`. */
  namespace: string;
  page: number;
  totalPages: number;
  totalItems?: number | undefined;
  className?: string | undefined;
}

export function AdminTablePagination({
  namespace,
  page,
  totalPages,
  totalItems,
  className,
}: AdminTablePaginationProps) {
  const t = useTranslations(namespace);
  const locale = useLocale();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const safeTotalPages = Math.max(1, Math.floor(totalPages) || 1);
  const current = Math.min(Math.max(1, Math.floor(page) || 1), safeTotalPages);
  const tokens = buildAdminPageWindow(current, safeTotalPages);

  const goToPage = (next: number) => {
    const target = Math.min(Math.max(next, 1), safeTotalPages);

    if (target === current || isPending) return;

    // Conserva filtros y orden vigentes; solo cambia (o elimina) `page`.
    const params = new URLSearchParams(searchParams.toString());

    if (target === 1) params.delete("page");
    else params.set("page", String(target));

    const query = params.toString();
    const href = query === "" ? pathname : `${pathname}?${query}`;

    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  };

  const numberFormatter = new Intl.NumberFormat(locale);
  const rangeLabel =
    totalItems !== undefined && totalItems > 0
      ? t("range", {
          start: numberFormatter.format(
            (current - 1) * ADMIN_TABLE_PAGE_SIZE + 1,
          ),
          end: numberFormatter.format(
            Math.min(current * ADMIN_TABLE_PAGE_SIZE, totalItems),
          ),
          total: numberFormatter.format(totalItems),
        })
      : null;

  return (
    <Pagination
      tone="admin"
      aria-label={t("label")}
      aria-busy={isPending}
      className={cn(
        "flex-wrap items-center justify-between gap-3 rounded-xl border border-admin-border bg-admin-surface px-3 py-2 text-admin-foreground",
        className,
      )}
    >
      <PaginationContent className="w-full flex-wrap items-center justify-between gap-2">
        <PaginationItem>
          <Button
            type="button"
            size="sm"
            variant="admin-outline"
            className="gap-1.5"
            disabled={current <= 1 || isPending}
            onClick={() => goToPage(current - 1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            {t("previous")}
          </Button>
        </PaginationItem>

        <PaginationItem className="flex flex-wrap items-center justify-center gap-1">
          {tokens.map((token, index) =>
            token === "ellipsis" ? (
              <PaginationEllipsis key={`ellipsis-${index}`} tone="admin" />
            ) : (
              <Button
                key={token}
                type="button"
                size="icon-sm"
                variant={
                  token === current ? "admin-selected" : "admin-ghost"
                }
                aria-current={token === current ? "page" : undefined}
                aria-label={t("pageNumber", { page: token })}
                className={cn(
                  token !== current && "text-muted-foreground",
                )}
                disabled={isPending}
                onClick={() => goToPage(token)}
              >
                {token}
              </Button>
            ),
          )}
        </PaginationItem>

        <PaginationItem>
          <Button
            type="button"
            size="sm"
            variant="admin-outline"
            className="gap-1.5"
            disabled={current >= safeTotalPages || isPending}
            onClick={() => goToPage(current + 1)}
          >
            {t("next")}
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </PaginationItem>
      </PaginationContent>

      {rangeLabel !== null && (
        <p className="w-full text-center text-[11px] text-muted-foreground sm:text-left">
          {rangeLabel}
        </p>
      )}
    </Pagination>
  );
}
