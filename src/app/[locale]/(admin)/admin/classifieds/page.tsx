export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ClassifiedStatus } from "@prisma/client";
import { ClassifiedsFilter } from "@/components/admin/classifieds/classifieds-filter";
import { ClassifiedsPagination } from "@/components/admin/classifieds/classifieds-pagination";
import { ClassifiedRowActions } from "@/components/admin/classifieds/classified-row-actions";
import { CreateClassifiedDialog } from "@/components/admin/classifieds/create-classified-dialog";
import { ClassifiedImage } from "@/components/shared/classified-image";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/prisma";

interface ClassifiedsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const PAGE_SIZE = 10;
const STATUS_VALUES = ["LIVE", "DRAFT", "SOLD"] as const;

function readStatus(
  value: string | string[] | undefined,
): ClassifiedStatus | null {
  const raw = Array.isArray(value) ? value[0] : value;

  return STATUS_VALUES.find((status) => status === raw) ?? null;
}

function readPage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);

  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 1;
}

function ClassifiedsSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-8 w-64 rounded-lg bg-muted" />
        <div className="h-8 w-36 rounded-lg bg-muted" />
      </div>
      <div className="h-96 rounded-xl border border-border bg-card" />
      <div className="h-12 rounded-xl border border-border bg-card" />
    </div>
  );
}

async function ClassifiedsContent({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: ClassifiedsPageProps["searchParams"];
}) {
  const t = await getTranslations("Admin.classifieds");

  await connection();

  const resolved = await searchParams;
  const status = readStatus(resolved.status);
  const requestedPage = readPage(resolved.page);
  const where = status ? { status } : {};

  const [total, makes, models, variants, locations] = await Promise.all([
    prisma.classified.count({ where }),
    prisma.make.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.model.findMany({
      select: { id: true, name: true, makeId: true },
      orderBy: { name: "asc" },
    }),
    prisma.modelVariant.findMany({
      select: { id: true, name: true, modelId: true },
      orderBy: { name: "asc" },
    }),
    prisma.location.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  const classifieds = await prisma.classified.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      slug: true,
      title: true,
      year: true,
      price: true,
      views: true,
      status: true,
      make: { select: { name: true } },
      model: { select: { name: true } },
      images: {
        orderBy: { isMain: "desc" },
        take: 1,
        select: { src: true, alt: true },
      },
    },
  });

  const statusLabels: Record<ClassifiedStatus, string> = {
    LIVE: t("filters.live"),
    DRAFT: t("filters.draft"),
    SOLD: t("filters.sold"),
  };

  const statusVariant: Record<
    ClassifiedStatus,
    "default" | "secondary" | "outline"
  > = {
    LIVE: "default",
    DRAFT: "secondary",
    SOLD: "outline",
  };

  const priceFormatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const numberFormatter = new Intl.NumberFormat(locale);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ClassifiedsFilter />
        <CreateClassifiedDialog
          makes={makes}
          models={models}
          variants={variants}
          locations={locations}
        />
      </div>

      {classifieds.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
          {t("table.empty")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full caption-bottom text-sm">
            <caption className="sr-only">{t("table.caption")}</caption>
            <thead>
              <tr className="border-b border-border">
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
                  className="h-9 px-3 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground"
                >
                  {t("table.views")}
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
              {classifieds.map((classified) => {
                const image = classified.images[0];
                const title =
                  classified.title ||
                  `${classified.year} ${classified.make.name} ${classified.model.name}`;

                return (
                  <tr
                    key={classified.id}
                    className="border-b border-border transition-colors last:border-0 hover:bg-muted/50"
                  >
                    <td className="px-3 py-3 align-middle">
                      <div className="flex items-center gap-3">
                        <ClassifiedImage
                          src={image?.src ?? null}
                          alt={image?.alt ?? title}
                          width={96}
                          height={72}
                          sizes="96px"
                          className="h-12 w-16 shrink-0 rounded-md object-cover"
                        />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate font-medium text-foreground">
                            {title}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {classified.make.name} · {classified.model.name} ·{" "}
                            {classified.year}
                          </span>
                          <span className="truncate font-mono text-[11px] text-muted-foreground">
                            {classified.slug}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <Badge variant={statusVariant[classified.status]}>
                        {statusLabels[classified.status]}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 align-middle font-medium tabular-nums text-foreground">
                      {priceFormatter.format(classified.price)}
                    </td>
                    <td className="px-3 py-3 align-middle tabular-nums text-muted-foreground">
                      {numberFormatter.format(classified.views)}
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <ClassifiedRowActions
                        id={classified.id}
                        status={classified.status}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ClassifiedsPagination totalPages={totalPages} />
    </div>
  );
}

export default async function AdminClassifiedsPage({
  params,
  searchParams,
}: ClassifiedsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.classifieds");

  return (
    <section className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {t("title")}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>
      </div>

      <Suspense fallback={<ClassifiedsSkeleton />}>
        <ClassifiedsContent locale={locale} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

