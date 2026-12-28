export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { TaxonomyTable, type TaxonomyTableRow } from "@/components/admin/settings/taxonomy/taxonomy-table";
import { TaxonomyPagination } from "@/components/admin/settings/taxonomy/taxonomy-pagination";
import { TaxonomyToolbar } from "@/components/admin/settings/taxonomy/taxonomy-toolbar";
import type {
  TaxonomyMakeOption,
  TaxonomyModelOption,
} from "@/components/admin/settings/taxonomy/taxonomy-form-sheet";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";

interface TaxonomyPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

type TaxonomyTab = "makes" | "models" | "variants";

const TABS: readonly TaxonomyTab[] = ["makes", "models", "variants"];
const PAGE_SIZE = 10;

function readSingle(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function readPage(value: string | string[] | undefined): number {
  const raw = readSingle(value);

  if (!/^\d+$/.test(raw)) return 1;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function readTab(value: string | string[] | undefined): TaxonomyTab {
  const raw = readSingle(value);

  return (TABS as readonly string[]).includes(raw)
    ? (raw as TaxonomyTab)
    : "makes";
}

function readPositiveInt(
  value: string | string[] | undefined,
): number | null {
  const raw = readSingle(value).trim();

  if (!/^\d+$/.test(raw)) return null;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function TaxonomySkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
      <div className="h-10 w-56 rounded-lg bg-admin-hover-soft" />
      <div className="h-96 rounded-xl border border-admin-border bg-admin-surface" />
    </div>
  );
}

async function TaxonomyContent({
  searchParams,
}: {
  searchParams: TaxonomyPageProps["searchParams"];
}) {
  await connection();
  const t = await getTranslations("Admin.settings.taxonomy");

  const resolved = await searchParams;
  const tab = readTab(resolved.tab);
  const query = readSingle(resolved.q).trim();
  const makeFilter = readPositiveInt(resolved.makeId);
  const modelFilter = readPositiveInt(resolved.modelId);
  const requestedPage = readPage(resolved.page);

  const nameFilter = {
    name: { contains: query, mode: "insensitive" as const },
  };
  const makeWhere = query === "" ? {} : nameFilter;
  const modelWhere = {
    ...(query === "" ? {} : nameFilter),
    ...(makeFilter === null ? {} : { makeId: makeFilter }),
  };
  const variantWhere = {
    ...(query === "" ? {} : nameFilter),
    ...(modelFilter === null ? {} : { modelId: modelFilter }),
    ...(makeFilter === null ? {} : { model: { makeId: makeFilter } }),
  };

  const activeCount =
    tab === "makes"
      ? prisma.make.count({ where: makeWhere })
      : tab === "models"
        ? prisma.model.count({ where: modelWhere })
        : prisma.modelVariant.count({ where: variantWhere });

  const [total, makeTotal, modelTotal, variantTotal, allMakes, allModels] =
    await Promise.all([
      activeCount,
      prisma.make.count(),
      prisma.model.count(),
      prisma.modelVariant.count(),
      prisma.make.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.model.findMany({
        select: {
          id: true,
          name: true,
          makeId: true,
          make: { select: { name: true } },
        },
        orderBy: { name: "asc" },
      }),
    ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const skip = (page - 1) * PAGE_SIZE;

  // Los formularios necesitan todas las opciones, no solo las filtradas por el
  // buscador; se cargan aparte para no depender del filtro de la tabla.
  const formMakeOptions: TaxonomyMakeOption[] = allMakes;
  const formModelOptions: TaxonomyModelOption[] = allModels
    .map((model) => ({
      id: model.id,
      name: model.name,
      makeId: model.makeId,
      makeName: model.make.name,
    }))
    .sort(
      (a, b) =>
        a.makeName.localeCompare(b.makeName) || a.name.localeCompare(b.name),
    );

  let rows: TaxonomyTableRow[] = [];

  if (tab === "makes") {
    const makes = await prisma.make.findMany({
      where: makeWhere,
      select: {
        id: true,
        name: true,
        image: true,
        _count: { select: { models: true, classifieds: true } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take: PAGE_SIZE,
    });

    rows = makes.map((make) => ({
      kind: "make",
      id: make.id,
      name: make.name,
      image: make.image,
      childCount: make._count.models,
      classifiedsCount: make._count.classifieds,
    }));
  } else if (tab === "models") {
    const models = await prisma.model.findMany({
      where: modelWhere,
      select: {
        id: true,
        name: true,
        makeId: true,
        make: { select: { name: true } },
        _count: { select: { modelVariants: true, classifieds: true } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take: PAGE_SIZE,
    });

    rows = models.map((model) => ({
      kind: "model",
      id: model.id,
      name: model.name,
      makeId: model.makeId,
      parentName: model.make.name,
      childCount: model._count.modelVariants,
      classifiedsCount: model._count.classifieds,
    }));
  } else {
    const variants = await prisma.modelVariant.findMany({
      where: variantWhere,
      select: {
        id: true,
        name: true,
        modelId: true,
        yearStart: true,
        yearEnd: true,
        model: { select: { name: true, make: { select: { name: true } } } },
        _count: { select: { classifieds: true } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take: PAGE_SIZE,
    });

    rows = variants.map((variant) => ({
      kind: "variant",
      id: variant.id,
      name: variant.name,
      modelId: variant.modelId,
      parentName: variant.model.name,
      makeName: variant.model.make.name,
      yearStart: variant.yearStart,
      yearEnd: variant.yearEnd,
      classifiedsCount: variant._count.classifieds,
    }));
  }

  return (
    <div className="flex flex-col gap-4">
      <TaxonomyToolbar
        makeOptions={formMakeOptions}
        modelOptions={formModelOptions}
        totals={{
          makes: makeTotal,
          models: modelTotal,
          variants: variantTotal,
        }}
      />
      <p className="text-xs text-muted-foreground">
        {t("count", { count: total })}
      </p>
      <TaxonomyTable
        kind={tab === "makes" ? "make" : tab === "models" ? "model" : "variant"}
        rows={rows}
        makeOptions={formMakeOptions}
        modelOptions={formModelOptions}
      />
      <TaxonomyPagination
        page={page}
        totalPages={totalPages}
        totalItems={total}
      />
    </div>
  );
}

export default async function AdminTaxonomyPage({
  params,
  searchParams,
}: TaxonomyPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.settings.taxonomy");

  return (
    <section className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2">
        <Breadcrumb aria-label={t("breadcrumb.label")}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href={routes.admin.dashboard} />}>
                {t("breadcrumb.admin")}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href={routes.admin.settings} />}>
                {t("breadcrumb.settings")}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{t("breadcrumb.current")}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-2xl font-extrabold tracking-tight text-admin-foreground sm:text-3xl">
          {t("pageTitle")}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("pageDescription")}
        </p>
      </div>
      <Suspense fallback={<TaxonomySkeleton />}>
        <TaxonomyContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

