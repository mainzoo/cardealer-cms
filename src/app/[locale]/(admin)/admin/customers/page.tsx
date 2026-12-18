export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { CustomerStatus, Prisma } from "@prisma/client";
import { CustomersFilter } from "@/components/admin/customers/customers-filter";
import { CustomersPagination } from "@/components/admin/customers/customers-pagination";
import {
  CustomersTable,
  type CustomerTableRow,
} from "@/components/admin/customers/customers-table";
import { prisma } from "@/lib/prisma";

interface CustomersPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const PAGE_SIZE = 10;
const STATUS_VALUES = [
  "INTERESTED",
  "CONTACTED",
  "PURCHASED",
  "COLD",
] as const;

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
  if (!(STATUS_VALUES as readonly string[]).includes(raw)) return null;

  return raw as CustomerStatus;
}

function readPage(value: string | string[] | undefined): number {
  const raw = readFirst(value);

  if (raw === null || !/^\d+$/.test(raw)) return 1;

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

const customerSelect = {
  id: true,
  firstname: true,
  lastname: true,
  email: true,
  phone: true,
  bookingDate: true,
  status: true,
  classified: {
    select: {
      id: true,
      title: true,
      year: true,
      make: { select: { name: true } },
      model: { select: { name: true } },
    },
  },
  location: { select: { id: true, name: true } },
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
  const query = readFirst(resolved.q)?.slice(0, 120) ?? null;
  const requestedPage = readPage(resolved.page);

  const where: Prisma.CustomerWhereInput = {};

  if (status !== null) {
    where.status = status;
  }

  if (query !== null) {
    where.OR = [
      { firstname: { contains: query, mode: "insensitive" } },
      { lastname: { contains: query, mode: "insensitive" } },
      { email: { contains: query, mode: "insensitive" } },
      { phone: { contains: query, mode: "insensitive" } },
    ];
  }

  const listQuery = (page: number) => ({
    where,
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: customerSelect,
  });

  const [total, requestedRows] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany(listQuery(requestedPage)),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const customers =
    page === requestedPage
      ? requestedRows
      : await prisma.customer.findMany(listQuery(page));

  const dateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
  });

  const rows: CustomerTableRow[] = customers.map((customer) => {
    const classified = customer.classified;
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
      location: customer.location?.name ?? null,
      bookingLabel:
        customer.bookingDate === null
          ? null
          : dateFormatter.format(customer.bookingDate),
      status: customer.status,
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <CustomersFilter />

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

