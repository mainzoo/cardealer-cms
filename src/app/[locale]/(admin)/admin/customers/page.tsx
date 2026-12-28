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
  type CustomerActiveReservation,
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
  createdAt: true,
} satisfies Prisma.CustomerSelect;

function CustomersSkeleton() {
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
   * Reservas activas de los clientes de la página actual: una sola consulta
   * batched por `customerId in customerIds` evita N+1. El grupo `COMPLETED`
   * alimenta el contador y la lista detallada alimenta la fila expandible.
   */
  const customerIds = customers.map((customer) => customer.id);

  const completedCounts =
    customerIds.length === 0
      ? []
      : await prisma.reservation.groupBy({
          by: ["customerId"],
          where: {
            customerId: { in: customerIds },
            status: "COMPLETED",
          },
          _count: { _all: true },
        });

  const completedByCustomer = new Map(
    completedCounts.map((group) => [group.customerId, group._count._all]),
  );

  const activeReservationRows =
    customerIds.length === 0
      ? []
      : await prisma.reservation.findMany({
          where: {
            customerId: { in: customerIds },
            status: { in: ["PENDING", "CONFIRMED"] },
          },
          orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            customerId: true,
            status: true,
            scheduledAt: true,
            classified: {
              select: {
                title: true,
                year: true,
                make: { select: { name: true } },
                model: { select: { name: true } },
                modelVariant: { select: { name: true } },
              },
            },
          },
        });

  const scheduledAtFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const registeredAtFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
  });

  const activeReservationsByCustomer = new Map<
    number,
    CustomerActiveReservation[]
  >();

  for (const reservation of activeReservationRows) {
    if (
      reservation.status !== "PENDING" &&
      reservation.status !== "CONFIRMED"
    ) {
      continue;
    }

    const vehicleLabel =
      reservation.classified.title?.trim() ||
      [
        reservation.classified.year,
        reservation.classified.make.name,
        reservation.classified.model.name,
        reservation.classified.modelVariant?.name,
      ]
        .filter((part): part is string | number => part !== null && part !== "")
        .join(" ");

    const details =
      activeReservationsByCustomer.get(reservation.customerId) ?? [];

    details.push({
      id: reservation.id,
      status: reservation.status,
      vehicleLabel,
      scheduledAtLabel: scheduledAtFormatter.format(reservation.scheduledAt),
    });
    activeReservationsByCustomer.set(reservation.customerId, details);
  }

  const rows: CustomerTableRow[] = customers.map((customer) => {
    const activeReservationDetails =
      activeReservationsByCustomer.get(customer.id) ?? [];

    return {
      id: customer.id,
      name: `${customer.firstname} ${customer.lastname}`.trim(),
      firstName: customer.firstname,
      lastName: customer.lastname,
      email: customer.email,
      phone: customer.phone?.trim() || null,
      registeredAtLabel: registeredAtFormatter.format(customer.createdAt),
      status: customer.status,
      activeReservations: activeReservationDetails.length,
      completedReservations: completedByCustomer.get(customer.id) ?? 0,
      activeReservationDetails,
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
        <h1 className="text-2xl font-extrabold tracking-tight text-admin-foreground sm:text-3xl">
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

