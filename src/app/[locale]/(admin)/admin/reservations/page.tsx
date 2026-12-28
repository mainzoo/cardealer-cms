export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Prisma, ReservationStatus } from "@prisma/client";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ReservationsFilter } from "@/components/admin/reservations/reservations-filter";
import { ReservationsPagination } from "@/components/admin/reservations/reservations-pagination";
import {
  DEFAULT_RESERVATION_SORT,
  isReservationSort,
  isReservationStatus,
  RESERVATIONS_PAGE_SIZE,
  RESERVATIONS_QUERY_MAX_LENGTH,
  type ReservationSort,
} from "@/components/admin/reservations/reservations-query";
import {
  ReservationsTable,
  type ReservationTableRow,
} from "@/components/admin/reservations/reservations-table";
import { prisma } from "@/lib/prisma";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

interface ReservationsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const PAGE_SIZE = RESERVATIONS_PAGE_SIZE;

function readFirst(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;

  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();

  return trimmed === "" ? null : trimmed;
}

function readStatus(
  value: string | string[] | undefined,
): ReservationStatus | null {
  const raw = readFirst(value)?.toUpperCase() ?? null;

  if (raw === null) return null;
  if (!isReservationStatus(raw)) return null;

  return raw;
}

function readPage(value: string | string[] | undefined): number {
  const raw = readFirst(value);

  if (raw === null || !/^\d+$/.test(raw)) return 1;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function readLocationFilter(
  value: string | string[] | undefined,
): number | null {
  const raw = readFirst(value);

  if (raw === null || !/^\d+$/.test(raw)) return null;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function readCustomerFilter(
  value: string | string[] | undefined,
): number | null {
  const raw = readFirst(value);

  if (raw === null || !/^\d+$/.test(raw)) return null;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function readSort(value: string | string[] | undefined): ReservationSort {
  const raw = readFirst(value);

  if (raw !== null && isReservationSort(raw)) {
    return raw;
  }

  return DEFAULT_RESERVATION_SORT;
}

function getReservationOrderBy(
  sort: ReservationSort,
): Prisma.ReservationOrderByWithRelationInput[] {
  switch (sort) {
    case "scheduled_desc":
      return [{ scheduledAt: "desc" }, { id: "desc" }];
    case "created_desc":
      return [{ createdAt: "desc" }, { id: "desc" }];
    case "created_asc":
      return [{ createdAt: "asc" }, { id: "asc" }];
    case "scheduled_asc":
    default:
      return [{ scheduledAt: "asc" }, { id: "asc" }];
  }
}

const reservationSelect = {
  id: true,
  status: true,
  scheduledAt: true,
  createdAt: true,
  customer: {
    select: {
      id: true,
      firstname: true,
      lastname: true,
      email: true,
      phone: true,
      status: true,
    },
  },
  classified: {
    select: {
      id: true,
      slug: true,
      title: true,
      year: true,
      make: { select: { name: true } },
      model: { select: { name: true } },
    },
  },
  location: { select: { id: true, name: true, timezone: true } },
  lifecycle: {
    orderBy: [{ changedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      oldStatus: true,
      newStatus: true,
      oldScheduledAt: true,
      newScheduledAt: true,
      actorType: true,
      actorId: true,
      reason: true,
      correlationId: true,
      changedAt: true,
    },
  },
} satisfies Prisma.ReservationSelect;

function ReservationsSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-8 w-full max-w-xs rounded-lg bg-admin-hover-soft" />
        <div className="h-8 w-64 rounded-lg bg-admin-hover-soft" />
      </div>
      <div className="h-96 rounded-xl border border-admin-border bg-admin-surface" />
      <div className="h-12 rounded-xl border border-admin-border bg-admin-surface" />
    </div>
  );
}

async function ReservationsContent({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: ReservationsPageProps["searchParams"];
}) {
  const t = await getTranslations("Admin.reservations");

  await connection();

  const resolved = await searchParams;
  const status = readStatus(resolved.status);
  const locationFilter = readLocationFilter(resolved.locationId);
  const customerFilter = readCustomerFilter(resolved.customerId);
  const sort = readSort(resolved.sort);
  const query =
    readFirst(resolved.q)?.slice(0, RESERVATIONS_QUERY_MAX_LENGTH) ?? null;
  const requestedPage = readPage(resolved.page);

  const where: Prisma.ReservationWhereInput = {};

  if (status !== null) {
    where.status = status;
  }

  if (locationFilter !== null) {
    where.locationId = locationFilter;
  }

  // Filtro exacto por cliente (enlace desde Clientes), compatible con `q`.
  if (customerFilter !== null) {
    where.customerId = customerFilter;
  }

  if (query !== null) {
    where.OR = [
      { customer: { firstname: { contains: query, mode: "insensitive" } } },
      { customer: { lastname: { contains: query, mode: "insensitive" } } },
      { customer: { email: { contains: query, mode: "insensitive" } } },
      { classified: { title: { contains: query, mode: "insensitive" } } },
      { classified: { make: { name: { contains: query, mode: "insensitive" } } } },
      {
        classified: {
          model: { name: { contains: query, mode: "insensitive" } },
        },
      },
    ];
  }

  const listQuery = (page: number) => ({
    where,
    orderBy: getReservationOrderBy(sort),
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: reservationSelect,
  });

  const [total, requestedRows, locations] = await Promise.all([
    prisma.reservation.count({ where }),
    prisma.reservation.findMany(listQuery(requestedPage)),
    prisma.location.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const reservations =
    page === requestedPage
      ? requestedRows
      : await prisma.reservation.findMany(listQuery(page));

  const dateTimeFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
  });

  const rows: ReservationTableRow[] = reservations.map((reservation) => {
    const classified = reservation.classified;
    const vehicle =
      classified.title ??
      `${classified.year} ${classified.make.name} ${classified.model.name}`;

    return {
      id: reservation.id,
      status: reservation.status,
      customerName:
        `${reservation.customer.firstname} ${reservation.customer.lastname}`.trim(),
      customerEmail: reservation.customer.email,
      customerPhone: reservation.customer.phone,
      customerStatus: reservation.customer.status,
      vehicle,
      vehicleSlug: classified.slug,
      location: reservation.location?.name ?? null,
      locationTimezone: reservation.location?.timezone ?? null,
      scheduledLabel: dateTimeFormatter.format(reservation.scheduledAt),
      scheduledAtIso: reservation.scheduledAt.toISOString(),
      createdLabel: dateFormatter.format(reservation.createdAt),
      history: reservation.lifecycle.map((event) => ({
        id: event.id,
        oldStatus: event.oldStatus,
        newStatus: event.newStatus,
        oldScheduledLabel:
          event.oldScheduledAt === null
            ? null
            : dateTimeFormatter.format(event.oldScheduledAt),
        newScheduledLabel:
          event.newScheduledAt === null
            ? null
            : dateTimeFormatter.format(event.newScheduledAt),
        actorType: event.actorType,
        actorId: event.actorId,
        reason: event.reason,
        correlationId: event.correlationId,
        changedLabel: dateTimeFormatter.format(event.changedAt),
      })),
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <ReservationsFilter locations={locations} />

      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          {t("table.results", { count: total })}
        </p>
        <ReservationsTable rows={rows} />
      </div>

      <ReservationsPagination totalPages={totalPages} />
    </div>
  );
}

export default async function AdminReservationsPage({
  params,
  searchParams,
}: ReservationsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.reservations");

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

      <Suspense fallback={<ReservationsSkeleton />}>
        <ReservationsContent locale={locale} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
