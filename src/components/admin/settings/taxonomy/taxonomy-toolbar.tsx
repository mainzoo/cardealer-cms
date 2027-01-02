"use client";

import { useEffect, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  parseAsInteger,
  parseAsString,
  useQueryStates,
} from "nuqs";
import {
  TaxonomyFormSheet,
  type TaxonomyKind,
  type TaxonomyMakeOption,
  type TaxonomyModelOption,
} from "@/components/admin/settings/taxonomy/taxonomy-form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TAB_VALUES = ["makes", "models", "variants"] as const;
type TaxonomyTab = (typeof TAB_VALUES)[number];

const ALL_FILTER = "ALL";

const TAB_TO_KIND: Record<TaxonomyTab, TaxonomyKind> = {
  makes: "make",
  models: "model",
  variants: "variant",
};

function isTab(value: string): value is TaxonomyTab {
  return (TAB_VALUES as readonly string[]).includes(value);
}

interface TaxonomyToolbarProps {
  makeOptions: TaxonomyMakeOption[];
  modelOptions: TaxonomyModelOption[];
  totals: { makes: number; models: number; variants: number };
}

export function TaxonomyToolbar({
  makeOptions,
  modelOptions,
  totals,
}: TaxonomyToolbarProps) {
  const t = useTranslations("Admin.settings.taxonomy");
  const [filters, setFilters] = useQueryStates(
    {
      tab: parseAsString,
      q: parseAsString,
      makeId: parseAsString,
      modelId: parseAsString,
      page: parseAsInteger,
    },
    { shallow: false },
  );
  const [search, setSearch] = useState(filters.q ?? "");
  const [lastQuery, setLastQuery] = useState(filters.q ?? "");
  const [createOpen, setCreateOpen] = useState(false);

  const externalQuery = filters.q ?? "";

  // Sincroniza el buscador ante navegación externa sin pisar lo que se escribe.
  if (externalQuery !== lastQuery) {
    setLastQuery(externalQuery);

    if (externalQuery.trim() !== search.trim()) {
      setSearch(externalQuery);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = search.trim();
      const current = (filters.q ?? "").trim();

      if (next !== current) {
        void setFilters({ q: next === "" ? null : next, page: null });
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [filters.q, search, setFilters]);

  const tab: TaxonomyTab =
    filters.tab !== null && isTab(filters.tab) ? filters.tab : "makes";
  const kind = TAB_TO_KIND[tab];

  const makeFilter =
    filters.makeId !== null && /^\d+$/.test(filters.makeId)
      ? filters.makeId
      : ALL_FILTER;
  const modelFilter =
    filters.modelId !== null && /^\d+$/.test(filters.modelId)
      ? filters.modelId
      : ALL_FILTER;

  const modelFilterOptions = modelOptions.filter((option) =>
    makeFilter === ALL_FILTER ? true : String(option.makeId) === makeFilter,
  );

  const tabCounts: Record<TaxonomyTab, number> = {
    makes: totals.makes,
    models: totals.models,
    variants: totals.variants,
  };

  const tabLabels: Record<TaxonomyTab, string> = {
    makes: t("tabs.makes"),
    models: t("tabs.models"),
    variants: t("tabs.variants"),
  };

  const changeTab = (next: TaxonomyTab) => {
    setCreateOpen(false);
    void setFilters({
      tab: next,
      makeId: null,
      modelId: null,
      page: null,
    });
  };

  const handleMakeChange = (value: string | null) => {
    void setFilters({
      makeId: value === null || value === ALL_FILTER ? null : value,
      modelId: null,
      page: null,
    });
  };

  const handleModelChange = (value: string | null) => {
    void setFilters({
      modelId: value === null || value === ALL_FILTER ? null : value,
      page: null,
    });
  };

  const clearSearch = () => {
    setSearch("");
    void setFilters({ q: null, page: null });
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label={t("tabs.ariaLabel")}
        className="flex flex-wrap items-center gap-1.5"
      >
        {TAB_VALUES.map((value) => {
          const isActive = tab === value;

          return (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={isActive ? "admin-selected" : "admin-outline"}
              aria-pressed={isActive}
              className="gap-1.5 border-admin-border"
              onClick={() => changeTab(value)}
            >
              {tabLabels[value]}
              <span className="text-[11px] tabular-nums opacity-70">
                {tabCounts[value]}
              </span>
            </Button>
          );
        })}
      </div>

      <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="absolute top-2.5 left-2.5 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input tone="admin"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("search.placeholder")}
            aria-label={t("search.label")}
            className="pr-8 pl-9"
          />
          {search !== "" && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label={t("search.clear")}
              title={t("search.clear")}
              className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-admin-hover-soft hover:text-admin-foreground focus-visible:ring-3 focus-visible:ring-admin-focus focus-visible:outline-none"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          {tab !== "makes" && (
            <Select
              value={makeFilter}
              onValueChange={handleMakeChange}
              items={[
                { value: ALL_FILTER, label: t("filters.allMakes") },
                ...makeOptions.map((option) => ({
                  value: String(option.id),
                  label: option.name,
                })),
              ]}
            >
              <SelectTrigger tone="admin"
                aria-label={t("filters.makeLabel")}
                className="w-[12rem] border-admin-border"
              >
                <SelectValue placeholder={t("filters.allMakes")} />
              </SelectTrigger>
              <SelectContent tone="admin">
                <SelectItem value={ALL_FILTER}>
                  {t("filters.allMakes")}
                </SelectItem>
                {makeOptions.map((option) => (
                  <SelectItem key={option.id} value={String(option.id)}>
                    {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {tab === "variants" && (
            <Select
              value={modelFilter}
              onValueChange={handleModelChange}
              items={[
                { value: ALL_FILTER, label: t("filters.allModels") },
                ...modelFilterOptions.map((option) => ({
                  value: String(option.id),
                  label: `${option.makeName} · ${option.name}`,
                })),
              ]}
            >
              <SelectTrigger tone="admin"
                aria-label={t("filters.modelLabel")}
                className="w-[14rem] border-admin-border"
              >
                <SelectValue placeholder={t("filters.allModels")} />
              </SelectTrigger>
              <SelectContent tone="admin">
                <SelectItem value={ALL_FILTER}>
                  {t("filters.allModels")}
                </SelectItem>
                {modelFilterOptions.map((option) => (
                  <SelectItem key={option.id} value={String(option.id)}>
                    {option.makeName} · {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button variant="admin"
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t(`create.${kind}`)}
          </Button>
        </div>
      </div>

      {createOpen && (
        <TaxonomyFormSheet
          key={kind}
          open
          kind={kind}
          mode="create"
          record={null}
          makeOptions={makeOptions}
          modelOptions={modelOptions}
          onOpenChange={setCreateOpen}
        />
      )}
    </div>
  );
}

