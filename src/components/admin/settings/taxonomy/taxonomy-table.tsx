"use client";

import { useTranslations } from "next-intl";
import {
  TaxonomyRowActions,
  type TaxonomyRowData,
} from "@/components/admin/settings/taxonomy/taxonomy-row-actions";
import type {
  TaxonomyMakeOption,
  TaxonomyModelOption,
} from "@/components/admin/settings/taxonomy/taxonomy-form-sheet";

export type TaxonomyTableKind = TaxonomyRowData["kind"];
export type TaxonomyTableRow = TaxonomyRowData;

interface TaxonomyTableProps {
  kind: TaxonomyTableKind;
  rows: TaxonomyTableRow[];
  makeOptions: TaxonomyMakeOption[];
  modelOptions: TaxonomyModelOption[];
}

const COLUMN_COUNT: Record<TaxonomyTableKind, number> = {
  make: 5,
  model: 5,
  variant: 6,
};

const headCellClass =
  "h-9 whitespace-nowrap px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground";
const bodyCellClass = "px-3 py-3 align-middle text-sm text-admin-foreground";

export function TaxonomyTable({
  kind,
  rows,
  makeOptions,
  modelOptions,
}: TaxonomyTableProps) {
  const t = useTranslations("Admin.settings.taxonomy");

  return (
    <div className="overflow-x-auto rounded-xl border border-admin-border bg-admin-surface">
      <table className="w-full caption-bottom text-sm">
        <caption className="sr-only">{t("table.caption")}</caption>
        <thead>
          <tr className="border-b border-admin-border">
            <th scope="col" className={headCellClass}>
              {t("table.name")}
            </th>
            {kind === "make" && (
              <th scope="col" className={`${headCellClass} min-w-[14rem]`}>
                {t("table.image")}
              </th>
            )}
            {kind === "model" && (
              <th scope="col" className={headCellClass}>
                {t("table.make")}
              </th>
            )}
            {kind === "variant" && (
              <>
                <th scope="col" className={headCellClass}>
                  {t("table.model")}
                </th>
                <th scope="col" className={headCellClass}>
                  {t("table.make")}
                </th>
                <th scope="col" className={headCellClass}>
                  {t("table.years")}
                </th>
              </>
            )}
            {kind !== "variant" && (
              <th scope="col" className={`${headCellClass} w-28 text-center`}>
                {kind === "make" ? t("table.models") : t("table.variants")}
              </th>
            )}
            <th scope="col" className={`${headCellClass} w-28 text-center`}>
              {t("table.classifieds")}
            </th>
            <th
              scope="col"
              className={`${headCellClass} min-w-[10rem] text-right`}
            >
              {t("table.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={COLUMN_COUNT[kind]}
                className="px-3 py-10 text-center text-sm text-muted-foreground"
              >
                {t(`table.empty.${kind}`)}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={`${row.kind}-${row.id}`}
                className="border-b border-admin-border transition-colors last:border-0 hover:bg-admin-hover-soft/50"
              >
                <td className={bodyCellClass}>
                  <span className="font-medium text-admin-foreground">{row.name}</span>
                </td>

                {row.kind === "make" && (
                  <td
                    className={`${bodyCellClass} max-w-[20rem] truncate font-mono text-[11px] text-muted-foreground`}
                    title={row.image}
                  >
                    {row.image === "" ? t("table.noImage") : row.image}
                  </td>
                )}

                {row.kind === "model" && (
                  <td className={`${bodyCellClass} whitespace-nowrap`}>
                    {row.parentName}
                  </td>
                )}

                {row.kind === "variant" && (
                  <>
                    <td className={`${bodyCellClass} whitespace-nowrap`}>
                      {row.parentName}
                    </td>
                    <td className={`${bodyCellClass} whitespace-nowrap`}>
                      {row.makeName}
                    </td>
                    <td
                      className={`${bodyCellClass} whitespace-nowrap tabular-nums text-muted-foreground`}
                    >
                      {row.yearStart}–{row.yearEnd}
                    </td>
                  </>
                )}

                {row.kind !== "variant" && (
                  <td
                    className={`${bodyCellClass} text-center tabular-nums text-muted-foreground`}
                  >
                    {row.childCount}
                  </td>
                )}

                <td
                  className={`${bodyCellClass} text-center tabular-nums text-muted-foreground`}
                >
                  {row.classifiedsCount}
                </td>

                <td className={`${bodyCellClass} pr-4 text-right`}>
                  <div className="flex justify-end">
                    <TaxonomyRowActions
                      row={row}
                      makeOptions={makeOptions}
                      modelOptions={modelOptions}
                    />
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

