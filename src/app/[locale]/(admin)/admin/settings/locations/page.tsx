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
}

function LocationsSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
      <div className="h-10 w-48 rounded-lg bg-muted" />
      <div className="h-96 rounded-xl border border-border bg-card" />
    </div>
  );
}

async function LocationsContent() {
  await connection();
  const t = await getTranslations("Admin.settings.locations");

  const locations = await prisma.location.findMany({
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
    orderBy: { name: "asc" },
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {t("count", { count: rows.length })}
        </p>
        <LocationCreateButton />
      </div>
      <LocationsTable rows={rows} />
    </div>
  );
}

export default async function AdminLocationsPage({
  params,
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
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {t("pageTitle")}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("pageDescription")}
        </p>
      </div>
      <Suspense fallback={<LocationsSkeleton />}>
        <LocationsContent />
      </Suspense>
    </section>
  );
}
