export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { CustomerStatus, Prisma } from "@prisma/client";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { CustomersFilter } from "@/components/admin/customers/customers-filter";
import { CustomersPagination } from "@/components/admin/customers/customers-pagination";
import {
  CUSTOMERS_PAGE_SIZE,
  CUSTOMERS_QUERY_MAX_LENGTH,
  DEFAULT_CUSTOMER_SORT,
  isCustomerSort,
  isCustomerStatus,
  type CustomerSort,
} from "@/components/admin/customers/customers-query";
import {
  CustomersTable,
  type CustomerTableRow,
} from "@/components/admin/customers/customers-table";
import { prisma } from "@/lib/prisma";
import { routes } from "@/config/routes";
import { Link } from "@/i18n/navigation";

interface CustomersPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const PAGE_SIZE = CUSTOMERS_PAGE_SIZE;

function readFirst(
  value: string | string[] | undefined,
): string | null {
  const raw = Array.isArray(value) ? value[0] : value;

  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();

  return trimmed === "" ? null : trimmed;
}

function readStatus(
  value: string | string[] | undefined,
): CustomerStatus | null {
  const raw = readFirst(value)?.toUpperCase() ?? null;

  if (raw === null) return null;
  if (!isCustomerStatus(raw)) return null;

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
): number | "unassigned" | null {
  const raw = readFirst(value);

  if (raw === null) return null;
  if (raw.toLowerCase() === "unassigned") return "unassigned";
  if (!/^\d+$/.test(raw)) return null;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function readSort(value: string | string[] | undefined): CustomerSort {
  const raw = readFirst(value);

  if (raw !== null && isCustomerSort(raw)) {
    return raw;
  }

  return DEFAULT_CUSTOMER_SORT;
}

function getCustomerOrderBy(
  sort: CustomerSort,
): Prisma.CustomerOrderByWithRelationInput[] {
  switch (sort) {
    case "created_asc":
      return [{ createdAt: "asc" }, { id: "asc" }];
    case "name_asc":
      return [{ lastname: "asc" }, { firstname: "asc" }, { id: "asc" }];
    case "status_asc":
      return [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }];
    case "created_desc":
    default:
      return [{ createdAt: "desc" }, { id: "desc" }];
  }
}

const customerSelect = {
  id: true,
  firstname: true,
  lastname: true,
  email: true,
  phone: true,
  status: true,
  lifecycle: {
    orderBy: [{ changedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      oldStatus: true,
      newStatus: true,
      actorType: true,
      actorId: true,
      source: true,
      reason: true,
      correlationId: true,
      changedAt: true,
    },
  },
} satisfies Prisma.CustomerSelect;

function CustomersSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-8 w-full max-w-xs rounded-lg bg-muted" />
        <div className="h-8 w-64 rounded-lg bg-muted" />
      </div>
      <div className="h-96 rounded-xl border border-border bg-card" />
      <div className="h-12 rounded-xl border border-border bg-card" />
    </div>
  );
}

async function CustomersContent({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: CustomersPageProps["searchParams"];
}) {
  const t = await getTranslations("Admin.customers");

  await connection();

  const resolved = await searchParams;
  const status = readStatus(resolved.status);
  const locationFilter = readLocationFilter(resolved.locationId);
  const sort = readSort(resolved.sort);
  const query = readFirst(resolved.q)?.slice(0, CUSTOMERS_QUERY_MAX_LENGTH) ?? null;
  const requestedPage = readPage(resolved.page);

  const where: Prisma.CustomerWhereInput = {};

  if (status !== null) {
    where.status = status;
  }

  if (locationFilter === "unassigned") {
    where.reservations = { none: { locationId: { not: null } } };
  } else if (locationFilter !== null) {
    where.reservations = { some: { locationId: locationFilter } };
  }

  if (query !== null) {
    where.OR = [
      { firstname: { contains: query, mode: "insensitive" } },
      { lastname: { contains: query, mode: "insensitive" } },
      { email: { contains: query, mode: "insensitive" } },
      { normalizedEmail: { contains: query, mode: "insensitive" } },
      { phone: { contains: query, mode: "insensitive" } },
    ];
  }

  const listQuery = (page: number) => ({
    where,
    orderBy: getCustomerOrderBy(sort),
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: customerSelect,
  });

  const [total, requestedRows, locations] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany(listQuery(requestedPage)),
    prisma.location.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const customers =
    page === requestedPage
      ? requestedRows
      : await prisma.customer.findMany(listQuery(page));

  /*
   * Segunda consulta acotada a los clientes de la página: evita N+1 y permite
   * separar la última reserva activa (PENDING/CONFIRMED) de la última
   * completada (COMPLETED). La activa gana como contexto de la fila; si no hay,
   * se conserva la completada como histórico.
   */
  const customerIds = customers.map((customer) => customer.id);

  const correlationIds = [
    ...new Set(
      customers.flatMap((customer) =>
        customer.lifecycle
          .map((event) => event.correlationId)
          .filter((value): value is string => value !== null),
      ),
    ),
  ];

  /*
   * Consultas por lote acotadas a la página (sin N+1):
   * - reservas de contexto de fila (activa/completada),
   * - eventos de `reservation_lifecycle` para los correlationId del timeline,
   * - conteos por cliente para el apoyo secundario de la fila.
   */
  const [reservationRows, correlatedLifecycle, reservationCounts] =
    await Promise.all([
      customerIds.length === 0
        ? Promise.resolve([])
        : prisma.reservation.findMany({
            where: {
              customerId: { in: customerIds },
              status: { in: ["PENDING", "CONFIRMED", "COMPLETED"] },
            },
            orderBy: [{ scheduledAt: "desc" }, { id: "desc" }],
            select: {
              customerId: true,
              status: true,
              createdAt: true,
              scheduledAt: true,
              classified: {
                select: {
                  title: true,
                  year: true,
                  make: { select: { name: true } },
                  model: { select: { name: true } },
                },
              },
              location: { select: { name: true } },
            },
          }),
      correlationIds.length === 0
        ? Promise.resolve([])
        : prisma.reservationLifeCycle.findMany({
            where: { correlationId: { in: correlationIds } },
            orderBy: [{ changedAt: "asc" }, { id: "asc" }],
            select: {
              correlationId: true,
              newStatus: true,
              oldScheduledAt: true,
              newScheduledAt: true,
              changedAt: true,
              reservation: {
                select: {
                  id: true,
                  status: true,
                  scheduledAt: true,
                  classified: {
                    select: {
                      title: true,
                      year: true,
                      make: { select: { name: true } },
                      model: { select: { name: true } },
                    },
                  },
                },
              },
            },
          }),
      customerIds.length === 0
        ? Promise.resolve([])
        : prisma.reservation.groupBy({
            by: ["customerId", "status"],
            where: { customerId: { in: customerIds } },
            _count: { _all: true },
          }),
    ]);

  type ReservationRow = (typeof reservationRows)[number];

  const activeReservationByCustomer = new Map<number, ReservationRow>();
  const completedReservationByCustomer = new Map<number, ReservationRow>();

  for (const reservation of reservationRows) {
    if (
      reservation.status === "PENDING" ||
      reservation.status === "CONFIRMED"
    ) {
      if (!activeReservationByCustomer.has(reservation.customerId)) {
        activeReservationByCustomer.set(reservation.customerId, reservation);
      }
      continue;
    }

    if (!completedReservationByCustomer.has(reservation.customerId)) {
      completedReservationByCustomer.set(reservation.customerId, reservation);
    }
  }

  type CorrelatedLifecycleRow = (typeof correlatedLifecycle)[number];

  const correlatedByCorrelationId = new Map<
    string,
    CorrelatedLifecycleRow[]
  >();

  for (const event of correlatedLifecycle) {
    if (event.correlationId === null) continue;

    const bucket = correlatedByCorrelationId.get(event.correlationId) ?? [];
    bucket.push(event);
    correlatedByCorrelationId.set(event.correlationId, bucket);
  }

  // Apoyo secundario de la fila: totales de reserva sin sustituir el estado.
  const reservationTotalsByCustomer = new Map<
    number,
    { total: number; completed: number }
  >();

  for (const group of reservationCounts) {
    const entry = reservationTotalsByCustomer.get(group.customerId) ?? {
      total: 0,
      completed: 0,
    };

    entry.total += group._count._all;

    if (group.status === "COMPLETED") {
      entry.completed += group._count._all;
    }

    reservationTotalsByCustomer.set(group.customerId, entry);
  }

  const dateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
  });
  const auditDateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  });

  /**
   * Contexto de reserva para un hito del timeline a partir de su
   * `correlationId`. En un cierre de venta, la misma correlación agrupa el
   * evento `COMPLETED` y las cancelaciones en cascada de otras reservas: se
   * prioriza `COMPLETED` y se descartan las cancelaciones si existe otra
   * contraparte. Sin correlación ni contraparte devuelve `null`.
   */
  const resolveReservationContext = (correlationId: string | null) => {
    if (correlationId === null) return null;

    const events = correlatedByCorrelationId.get(correlationId);

    if (events === undefined || events.length === 0) return null;

    const nonCancelled = events.filter(
      (event) => event.newStatus !== "CANCELLED",
    );
    const pool = nonCancelled.length > 0 ? nonCancelled : events;
    const chosen =
      pool.find((event) => event.newStatus === "COMPLETED") ?? pool[0];

    const classified = chosen.reservation.classified;
    const scheduledAt =
      chosen.newScheduledAt ??
      chosen.oldScheduledAt ??
      chosen.reservation.scheduledAt;

    return {
      vehicle:
        classified.title ??
        `${classified.year} ${classified.make.name} ${classified.model.name}`,
      scheduledLabel: dateFormatter.format(scheduledAt),
      status: chosen.newStatus,
    };
  };

  const rows: CustomerTableRow[] = customers.map((customer) => {
    const activeReservation =
      activeReservationByCustomer.get(customer.id) ?? null;
    const reservation =
      activeReservation ?? completedReservationByCustomer.get(customer.id) ?? null;
    const classified = reservation?.classified ?? null;
    const vehicle =
      classified === null
        ? null
        : (classified.title ??
          `${classified.year} ${classified.make.name} ${classified.model.name}`);

    return {
      id: customer.id,
      name: `${customer.firstname} ${customer.lastname}`.trim(),
      email: customer.email,
      phone: customer.phone,
      vehicle,
      location: reservation?.location?.name ?? null,
      bookingLabel:
        reservation === null
          ? null
          : dateFormatter.format(reservation.scheduledAt),
      reservationCreatedLabel:
        reservation === null
          ? null
          : dateFormatter.format(reservation.createdAt),
      status: customer.status,
      activeReservationStatus: activeReservation?.status ?? null,
      reservationsTotal:
        reservationTotalsByCustomer.get(customer.id)?.total ?? 0,
      reservationsCompleted:
        reservationTotalsByCustomer.get(customer.id)?.completed ?? 0,
      history: customer.lifecycle.map((event) => ({
        id: event.id,
        oldStatus: event.oldStatus,
        newStatus: event.newStatus,
        actorType: event.actorType,
        actorId: event.actorId,
        source: event.source,
        reason: event.reason,
        correlationId: event.correlationId,
        changedLabel: auditDateFormatter.format(event.changedAt),
        reservationContext:
          event.source === "RESERVATION" || event.source === "SALE_CLOSING"
            ? resolveReservationContext(event.correlationId)
            : null,
      })),
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <CustomersFilter locations={locations} />

      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          {t("table.results", { count: total })}
        </p>
        <CustomersTable rows={rows} />
      </div>

      <CustomersPagination totalPages={totalPages} />
    </div>
  );
}

export default async function AdminCustomersPage({
  params,
  searchParams,
}: CustomersPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.customers");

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
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {t("title")}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>
      </div>

      <Suspense fallback={<CustomersSkeleton />}>
        <CustomersContent locale={locale} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

