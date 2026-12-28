"use client";

import { useState, useTransition } from "react";
import type { ClassifiedStatus, OdoUnit } from "@prisma/client";
import { LoaderCircle, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { deleteClassifiedsBatchAction } from "@/app/actions/classified.action";
import { ClassifiedRowActions } from "@/components/admin/classifieds/classified-row-actions";
import { ClassifiedImage } from "@/components/shared/classified-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";

export interface ClassifiedTableRow {
  id: number;
  title: string;
  subtitle: string;
  slug: string;
  imageSrc: string | null;
  imageAlt: string;
  status: ClassifiedStatus;
  priceLabel: string;
  vin: string | null;
  odoReading: number;
  odoUnit: OdoUnit;
  locationName: string | null;
  /** Reservas PENDING/CONFIRMED del vehículo. */
  activeReservations: number;
  /** Reservas COMPLETED que respaldan una venta cerrada. */
  completedReservations: number;
}

interface ClassifiedsTableProps {
  rows: ClassifiedTableRow[];
  locale: string;
}

const DELETABLE_STATUSES: readonly ClassifiedStatus[] = ["DRAFT", "LIVE"];

const statusVariant: Record<
  ClassifiedStatus,
  "admin" | "admin-outline"
> = {
  LIVE: "admin",
  DRAFT: "admin-outline",
  SOLD: "admin-outline",
};

function isExternalSrc(src: string | null): boolean {
  return typeof src === "string" && /^https?:\/\//i.test(src);
}

export function ClassifiedsTable({ rows, locale }: ClassifiedsTableProps) {
  const t = useTranslations("Admin.classifieds");
  const router = useRouter();
  const odometerFormatter = new Intl.NumberFormat(locale);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<
    "" | "HAS_RESERVATIONS" | "ERROR"
  >("");
  const [isPending, startTransition] = useTransition();
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);

  const eligibleRows = rows.filter((row) =>
    DELETABLE_STATUSES.includes(row.status),
  );
  const allEligibleSelected =
    eligibleRows.length > 0 &&
    eligibleRows.every((row) => selectedIds.includes(row.id));

  const statusLabels: Record<ClassifiedStatus, string> = {
    LIVE: t("filters.live"),
    DRAFT: t("filters.draft"),
    SOLD: t("filters.sold"),
  };

  const toggleRow = (id: number) => {
    setFeedback("");
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  };

  const toggleAll = () => {
    setFeedback("");
    setSelectedIds(
      allEligibleSelected ? [] : eligibleRows.map((row) => row.id),
    );
  };

  const removeSelected = () => {
    if (selectedIds.length === 0 || isPending) return;

    setFeedback("");
    setBulkConfirmOpen(true);
  };

  const confirmRemoveSelected = () => {
    if (selectedIds.length === 0) return;

    const formData = new FormData();
    formData.append("ids", JSON.stringify(selectedIds));

    startTransition(async () => {
      const result = await deleteClassifiedsBatchAction(formData);

      setBulkConfirmOpen(false);

      if (!result.success) {
        setFeedback(
          result.message === "HAS_RESERVATIONS" ? "HAS_RESERVATIONS" : "ERROR",
        );
        return;
      }

      setSelectedIds([]);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {selectedIds.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-admin-border bg-admin-hover-soft/50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-admin-foreground">
              {t("bulk.selected", { count: selectedIds.length })}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {t("bulk.onlyDraftOrLive")}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {feedback !== "" && (
              <p role="alert" className="text-xs text-destructive">
                {feedback === "HAS_RESERVATIONS"
                  ? t("bulk.hasReservations")
                  : t("bulk.error")}
              </p>
            )}
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={isPending}
              onClick={removeSelected}
              className="gap-1.5"
            >
              {isPending ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              {t("bulk.delete")}
            </Button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-admin-border bg-admin-surface">
        <table className="w-full caption-bottom text-sm">
          <caption className="sr-only">{t("table.caption")}</caption>
          <thead>
            <tr className="border-b border-admin-border">
              <th scope="col" className="h-9 w-10 px-3 text-left align-middle">
                <input
                  type="checkbox"
                  checked={allEligibleSelected}
                  onChange={toggleAll}
                  disabled={eligibleRows.length === 0 || isPending}
                  aria-label={t("table.selectAll")}
                  className="size-4 rounded border-admin-border accent-admin-action disabled:opacity-40"
                />
              </th>
              <th
                scope="col"
                className="h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground"
              >
                {t("table.vehicle")}
              </th>
              <th
                scope="col"
                className="h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground"
              >
                {t("table.vin")}
              </th>
              <th
                scope="col"
                className="h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground"
              >
                {t("table.odometer")}
              </th>
              <th
                scope="col"
                className="h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground"
              >
                {t("table.location")}
              </th>
              <th
                scope="col"
                className="h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground"
              >
                {t("table.status")}
              </th>
              <th
                scope="col"
                className="h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground"
              >
                {t("table.price")}
              </th>
              <th
                scope="col"
                className="h-9 px-3 text-right align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground"
              >
                {t("table.actions")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-10 text-center text-sm text-muted-foreground"
                >
                  {t("table.empty")}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const canDelete = DELETABLE_STATUSES.includes(row.status);
                const isSelected = selectedIds.includes(row.id);

                return (
                  <tr
                    key={row.id}
                    className={`border-b border-admin-border transition-colors last:border-0 hover:bg-admin-hover-soft/50 ${
                      isSelected ? "bg-admin-hover-soft/40" : ""
                    }`}
                  >
                    <td className="px-3 py-3 align-middle">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!canDelete || isPending}
                        onChange={() => toggleRow(row.id)}
                        aria-label={t("table.selectRow", { title: row.title })}
                        title={
                          canDelete ? undefined : t("table.soldNotSelectable")
                        }
                        className="size-4 rounded border-admin-border accent-admin-action disabled:opacity-40"
                      />
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <div className="flex items-center gap-3">
                        <ClassifiedImage
                          src={row.imageSrc}
                          alt={row.imageAlt}
                          width={96}
                          height={72}
                          sizes="96px"
                          unoptimized={isExternalSrc(row.imageSrc)}
                          className="h-12 w-16 shrink-0 rounded-md object-cover"
                        />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate font-medium text-admin-foreground">
                            {row.title}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {row.subtitle}
                          </span>
                          <span className="truncate font-mono text-[11px] text-muted-foreground">
                            {row.slug}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <span className="font-mono text-xs text-muted-foreground">
                        {row.vin ?? t("table.noVin")}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-middle whitespace-nowrap tabular-nums text-admin-foreground">
                      {odometerFormatter.format(row.odoReading)}{" "}
                      <span className="text-xs text-muted-foreground">
                        {t(`table.odoUnits.${row.odoUnit}`)}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-middle">
                      {row.locationName ?? (
                        <span className="text-xs text-muted-foreground">
                          {t("table.noLocation")}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <Badge variant={statusVariant[row.status]}>
                        {statusLabels[row.status]}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 align-middle font-medium tabular-nums text-admin-foreground">
                      {row.priceLabel}
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <ClassifiedRowActions
                        id={row.id}
                        status={row.status}
                        activeReservations={row.activeReservations}
                        completedReservations={row.completedReservations}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Dialog
        open={bulkConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setBulkConfirmOpen(false);
          }
        }}
      >
        <DialogContent tone="admin" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("bulk.confirmTitle")}</DialogTitle>
            <DialogDescription>
              {t("bulk.confirmDelete", { count: selectedIds.length })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter showCloseButton={false}>
            <DialogClose render={<Button type="button" variant="admin-outline" />}>
              {t("bulk.dismiss")}
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={confirmRemoveSelected}
              className="gap-1.5"
            >
              {isPending && (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {t("bulk.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
