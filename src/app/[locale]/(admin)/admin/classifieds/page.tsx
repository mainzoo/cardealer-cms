export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ClassifiedStatus, Prisma } from "@prisma/client";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ClassifiedsFilter } from "@/components/admin/classifieds/classifieds-filter";
import { ClassifiedsPagination } from "@/components/admin/classifieds/classifieds-pagination";
import {
  DEFAULT_CLASSIFIED_SORT,
  isClassifiedSort,
  UNASSIGNED_LOCATION_FILTER,
  type ClassifiedSort,
} from "@/components/admin/classifieds/classifieds-query";
import {
  ClassifiedsTable,
  type ClassifiedTableRow,
} from "@/components/admin/classifieds/classifieds-table";
import { CreateClassifiedDialog } from "@/components/admin/classifieds/create-classified-dialog";
import { prisma } from "@/lib/prisma";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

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

  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return 1;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function readQuery(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;

  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();

  return trimmed === "" ? null : trimmed.slice(0, 120);
}

function readLocationFilter(
  value: string | string[] | undefined,
): number | "unassigned" | null {
  const raw = Array.isArray(value) ? value[0] : value;

  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();

  if (trimmed === UNASSIGNED_LOCATION_FILTER) return "unassigned";
  if (!/^\d+$/.test(trimmed)) return null;

  const parsed = Number(trimmed);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function readSort(value: string | string[] | undefined): ClassifiedSort {
  const raw = Array.isArray(value) ? value[0] : value;

  return typeof raw === "string" && isClassifiedSort(raw)
    ? raw
    : DEFAULT_CLASSIFIED_SORT;
}

function getOrderBy(
  sort: ClassifiedSort,
): Prisma.ClassifiedOrderByWithRelationInput[] {
  switch (sort) {
    case "created_asc":
      return [{ createdAt: "asc" }, { id: "asc" }];
    case "location_asc":
      return [{ location: { name: "asc" } }, { id: "asc" }];
    case "created_desc":
    default:
      return [{ createdAt: "desc" }, { id: "desc" }];
  }
}

function ClassifiedsSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-8 w-64 rounded-lg bg-admin-hover-soft" />
        <div className="h-8 w-36 rounded-lg bg-admin-hover-soft" />
      </div>
      <div className="h-96 rounded-xl border border-admin-border bg-admin-surface" />
      <div className="h-12 rounded-xl border border-admin-border bg-admin-surface" />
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
  await connection();

  const resolved = await searchParams;
  const status = readStatus(resolved.status);
  const query = readQuery(resolved.q);
  const locationFilter = readLocationFilter(resolved.locationId);
  const sort = readSort(resolved.sort);
  const requestedPage = readPage(resolved.page);

  const where: Prisma.ClassifiedWhereInput = {};

  if (status !== null) {
    where.status = status;
  }

  if (locationFilter === "unassigned") {
    where.locationId = null;
  } else if (locationFilter !== null) {
    where.locationId = locationFilter;
  }

  if (query !== null) {
    where.OR = [
      { title: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
      { vin: { contains: query, mode: "insensitive" } },
      { make: { is: { name: { contains: query, mode: "insensitive" } } } },
      { model: { is: { name: { contains: query, mode: "insensitive" } } } },
    ];
  }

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
    orderBy: getOrderBy(sort),
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      slug: true,
      title: true,
      vin: true,
      year: true,
      price: true,
      odoReading: true,
      odoUnit: true,
      status: true,
      make: { select: { name: true } },
      model: { select: { name: true } },
      location: { select: { name: true } },
      images: {
        orderBy: [{ isMain: "desc" }, { id: "asc" }],
        take: 1,
        select: { src: true, alt: true },
      },
      reservations: { select: { status: true } },
    },
  });

  const priceFormatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  const rows: ClassifiedTableRow[] = classifieds.map((classified) => {
    const image = classified.images[0];
    const title =
      classified.title ||
      `${classified.year} ${classified.make.name} ${classified.model.name}`;

    return {
      id: classified.id,
      title,
      subtitle: `${classified.make.name} · ${classified.model.name} · ${classified.year}`,
      slug: classified.slug,
      imageSrc: image?.src ?? null,
      imageAlt: image?.alt ?? title,
      status: classified.status,
      priceLabel: priceFormatter.format(classified.price),
      vin: classified.vin,
      odoReading: classified.odoReading,
      odoUnit: classified.odoUnit,
      locationName: classified.location?.name ?? null,
      activeReservations: classified.reservations.filter(
        (reservation) =>
          reservation.status === "PENDING" || reservation.status === "CONFIRMED",
      ).length,
      completedReservations: classified.reservations.filter(
        (reservation) => reservation.status === "COMPLETED",
      ).length,
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <ClassifiedsFilter locations={locations} />
        </div>
        <CreateClassifiedDialog
          makes={makes}
          models={models}
          variants={variants}
          locations={locations}
        />
      </div>

      <ClassifiedsTable rows={rows} locale={locale} />

      <ClassifiedsPagination
        page={page}
        totalPages={totalPages}
        totalItems={total}
      />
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
        <Breadcrumb aria-label={t("breadcrumb.label")}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href={routes.admin.dashboard} />}>
                {t("breadcrumb.admin")}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{t("breadcrumb.current")}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="text-2xl font-extrabold tracking-tight text-admin-foreground sm:text-3xl">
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

