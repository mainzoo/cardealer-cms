"use client";

import { useState, useTransition } from "react";
import { ChevronDown, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  deleteMakeAction,
  deleteModelAction,
  deleteModelVariantAction,
  type TaxonomyActionState,
  type TaxonomyMessageCode,
} from "@/app/actions/taxonomy.action";
import {
  TaxonomyFormSheet,
  type TaxonomyFormRecord,
  type TaxonomyMakeOption,
  type TaxonomyModelOption,
} from "@/components/admin/settings/taxonomy/taxonomy-form-sheet";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "@/i18n/navigation";

export type TaxonomyRowData =
  | {
      kind: "make";
      id: number;
      name: string;
      image: string;
      childCount: number;
      classifiedsCount: number;
    }
  | {
      kind: "model";
      id: number;
      name: string;
      makeId: number;
      parentName: string;
      childCount: number;
      classifiedsCount: number;
    }
  | {
      kind: "variant";
      id: number;
      name: string;
      modelId: number;
      parentName: string;
      makeName: string;
      yearStart: number;
      yearEnd: number;
      classifiedsCount: number;
    };

interface TaxonomyRowActionsProps {
  row: TaxonomyRowData;
  makeOptions: TaxonomyMakeOption[];
  modelOptions: TaxonomyModelOption[];
}

function toFormRecord(row: TaxonomyRowData): TaxonomyFormRecord {
  if (row.kind === "make") {
    return {
      kind: "make",
      id: row.id,
      name: row.name,
      image: row.image,
    };
  }

  if (row.kind === "model") {
    return {
      kind: "model",
      id: row.id,
      name: row.name,
      makeId: row.makeId,
    };
  }

  return {
    kind: "variant",
    id: row.id,
    name: row.name,
    modelId: row.modelId,
    yearStart: row.yearStart,
    yearEnd: row.yearEnd,
  };
}

function blockReason(row: TaxonomyRowData): TaxonomyMessageCode | null {
  if (row.kind === "make" && row.childCount > 0) return "HAS_MODELS";
  if (row.kind === "model" && row.childCount > 0) return "HAS_VARIANTS";
  if (row.classifiedsCount > 0) return "HAS_CLASSIFIEDS";

  return null;
}

function deleteActionFor(kind: TaxonomyRowData["kind"]) {
  if (kind === "make") return deleteMakeAction;
  if (kind === "model") return deleteModelAction;

  return deleteModelVariantAction;
}

export function TaxonomyRowActions({
  row,
  makeOptions,
  modelOptions,
}: TaxonomyRowActionsProps) {
  const t = useTranslations("Admin.settings.taxonomy");
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [feedback, setFeedback] = useState<TaxonomyActionState | null>(null);
  const [isPending, startTransition] = useTransition();

  const blocked = blockReason(row);

  const remove = () => {
    if (blocked !== null || isPending) return;

    const confirmed = window.confirm(t("actions.confirmDelete", { name: row.name }));
    if (!confirmed) return;

    setFeedback(null);

    const formData = new FormData();
    formData.append("id", String(row.id));

    startTransition(async () => {
      const result = await deleteActionFor(row.kind)(formData);
      setFeedback(result);

      if (result.success) router.refresh();
    });
  };

  return (
    <div className="flex min-w-0 flex-col items-end gap-1">
      <div aria-busy={isPending}>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                size="sm"
                variant="admin-outline"
                disabled={isPending}
                aria-label={t("actions.label", { name: row.name })}
                className="gap-1.5 border-admin-border"
              />
            }
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
            {t("actions.menuLabel")}
            <ChevronDown
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent tone="admin" align="end" className="z-50 min-w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                {t("actions.usage", {
                  classifieds: row.classifiedsCount,
                  children: row.kind === "variant" ? 0 : row.childCount,
                })}
              </DropdownMenuLabel>
              <DropdownMenuItem onClick={() => setEditOpen(true)}>
                <Pencil className="size-4" aria-hidden="true" />
                {t("actions.edit")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {blocked !== null && (
                <DropdownMenuLabel>
                  {t("actions.blocked", {
                    reason: t(`errors.${blocked}`),
                  })}
                </DropdownMenuLabel>
              )}
              <DropdownMenuItem
                disabled={blocked !== null || isPending}
                onClick={remove}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {t("actions.delete")}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {editOpen && (
        <TaxonomyFormSheet
          open
          kind={row.kind}
          mode="edit"
          record={toFormRecord(row)}
          makeOptions={makeOptions}
          modelOptions={modelOptions}
          onOpenChange={setEditOpen}
        />
      )}

      {isPending ? (
        <p role="status" aria-live="polite" className="text-[11px] text-muted-foreground">
          {t("actions.deleting")}
        </p>
      ) : feedback !== null ? (
        <p
          role={feedback.success ? "status" : "alert"}
          className={
            feedback.success
              ? "text-[11px] text-muted-foreground"
              : "text-[11px] text-destructive"
          }
        >
          {feedback.success
            ? t("actions.deleted")
            : t(`errors.${feedback.message}`)}
        </p>
      ) : null}
    </div>
  );
}

