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
import { LocationCreateButton } from "@/components/admin/settings/locations/location-create-button";
import { LocationsFilter } from "@/components/admin/settings/locations/locations-filter";
import { LocationsPagination } from "@/components/admin/settings/locations/locations-pagination";
import {
  LocationsTable,
  type LocationTableRow,
} from "@/components/admin/settings/locations/locations-table";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import {
  dedupeLocationPhones,
  parseLocationPhones,
} from "@/lib/location-phones";

interface LocationsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

type LocationStatusFilter = "all" | "active" | "inactive";

const PAGE_SIZE = 10;

function readPage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;

  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return 1;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function readStatus(
  value: string | string[] | undefined,
): LocationStatusFilter {
  const raw = Array.isArray(value) ? value[0] : value;

  return raw === "active" || raw === "inactive" ? raw : "all";
}

function LocationsSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
      <div className="h-10 w-48 rounded-lg bg-admin-hover-soft" />
      <div className="h-96 rounded-xl border border-admin-border bg-admin-surface" />
    </div>
  );
}

async function LocationsContent({
  searchParams,
}: {
  searchParams: LocationsPageProps["searchParams"];
}) {
  await connection();
  const t = await getTranslations("Admin.settings.locations");

  const resolved = await searchParams;
  const status = readStatus(resolved.status);
  const requestedPage = readPage(resolved.page);

  const where =
    status === "active"
      ? { isActive: true }
      : status === "inactive"
        ? { isActive: false }
        : {};

  const total = await prisma.location.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  const locations = await prisma.location.findMany({
    where,
    select: {
      id: true,
      name: true,
      slug: true,
      address: true,
      city: true,
      state: true,
      zipCode: true,
      country: true,
      phones: true,
      businessHours: true,
      email: true,
      timezone: true,
      latitude: true,
      longitude: true,
      isActive: true,
      _count: {
        select: { classifieds: true, reservations: true },
      },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  const rows: LocationTableRow[] = locations.map((location) => {
    const phones = dedupeLocationPhones(parseLocationPhones(location.phones));

    return {
      id: location.id,
      name: location.name,
      slug: location.slug,
      address: location.address,
      city: location.city,
      state: location.state,
      zipCode: location.zipCode,
      country: location.country,
      phones,
      businessHours: location.businessHours,
      email: location.email,
      timezone: location.timezone,
      latitude: location.latitude,
      longitude: location.longitude,
      isActive: location.isActive,
      classifiedsCount: location._count.classifieds,
      reservationsCount: location._count.reservations,
      primaryPhone: phones.find((phone) => phone.isPrimary)?.number ?? phones[0]?.number ?? null,
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:ml-auto sm:w-auto sm:gap-3">
        <LocationsFilter />
        <LocationCreateButton />
      </div>
      <p className="text-xs text-muted-foreground">
        {t("count", { count: total })}
      </p>
      <LocationsTable rows={rows} />
      <LocationsPagination
        page={page}
        totalPages={totalPages}
        totalItems={total}
      />
    </div>
  );
}

export default async function AdminLocationsPage({
  params,
  searchParams,
}: LocationsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.settings.locations");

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
      <Suspense fallback={<LocationsSkeleton />}>
        <LocationsContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
