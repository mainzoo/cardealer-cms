export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ClassifiedStatus, CustomerStatus } from "@prisma/client";
import { Car, Package, ShoppingCart, UserPlus } from "lucide-react";
import { AdminKpiCard } from "@/components/admin/admin-kpi-card";
import { prisma } from "@/lib/prisma";
import { calculatePercentageChange } from "@/lib/utils";

interface DashboardPageProps {
  params: Promise<{ locale: string }>;
}

interface MonthRange {
  start: Date;
  end: Date;
}

/**
 * Rango mensual en UTC con límite inferior inclusivo y superior exclusivo,
 * de modo que dos meses consecutivos nunca se solapan.
 */
function getMonthRange(offset: number, now: Date = new Date()): MonthRange {
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1),
  );
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset + 1, 1),
  );

  return { start, end };
}

async function getDashboardData() {
  await connection();

  const currentMonth = getMonthRange(0);
  const previousMonth = getMonthRange(-1);

  const [
    soldThisMonth,
    soldLastMonth,
    newCustomersThisMonth,
    newCustomersLastMonth,
    purchasedThisMonth,
    purchasedLastMonth,
    activeListings,
  ] = await Promise.all([
    prisma.classified.count({
      where: {
        status: ClassifiedStatus.SOLD,
        updatedAt: { gte: currentMonth.start, lt: currentMonth.end },
      },
    }),
    prisma.classified.count({
      where: {
        status: ClassifiedStatus.SOLD,
        updatedAt: { gte: previousMonth.start, lt: previousMonth.end },
      },
    }),
    prisma.customer.count({
      where: {
        createdAt: { gte: currentMonth.start, lt: currentMonth.end },
      },
    }),
    prisma.customer.count({
      where: {
        createdAt: { gte: previousMonth.start, lt: previousMonth.end },
      },
    }),
    prisma.customer.count({
      where: {
        status: CustomerStatus.PURCHASED,
        updatedAt: { gte: currentMonth.start, lt: currentMonth.end },
      },
    }),
    prisma.customer.count({
      where: {
        status: CustomerStatus.PURCHASED,
        updatedAt: { gte: previousMonth.start, lt: previousMonth.end },
      },
    }),
    prisma.classified.count({
      where: { status: ClassifiedStatus.LIVE },
    }),
  ]);

  return {
    soldThisMonth,
    soldLastMonth,
    newCustomersThisMonth,
    newCustomersLastMonth,
    purchasedThisMonth,
    purchasedLastMonth,
    activeListings,
  };
}

function DashboardKpiSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid animate-pulse grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
        >
          <div className="h-3 w-24 rounded-full bg-muted" />
          <div className="h-8 w-20 rounded-md bg-muted" />
          <div className="h-3 w-32 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}

/**
 * Métricas reales del panel. `connection()` marca el componente como dinámico
 * antes de consultar PostgreSQL (compatible con `cacheComponents: true`).
 */
async function DashboardKpis({ locale }: { locale: string }) {
  const t = await getTranslations("Admin.dashboard");
  const data = await getDashboardData();

  const monthComparison = t("metrics.comparison");
  const newLabel = t("metrics.new");

  const buildChange = (
    current: number,
    previous: number,
  ): { change: number | undefined; isNew: boolean } => ({
    change:
      previous > 0 ? calculatePercentageChange(current, previous) : undefined,
    isNew: previous === 0 && current > 0,
  });

  const sold = buildChange(data.soldThisMonth, data.soldLastMonth);
  const newCustomers = buildChange(
    data.newCustomersThisMonth,
    data.newCustomersLastMonth,
  );
  const purchased = buildChange(
    data.purchasedThisMonth,
    data.purchasedLastMonth,
  );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <AdminKpiCard
        title={t("metrics.sold.title")}
        value={data.soldThisMonth}
        locale={locale}
        comparison={monthComparison}
        change={sold.change}
        isNew={sold.isNew}
        newLabel={newLabel}
        icon={Car}
      />
      <AdminKpiCard
        title={t("metrics.newCustomers.title")}
        value={data.newCustomersThisMonth}
        locale={locale}
        comparison={monthComparison}
        change={newCustomers.change}
        isNew={newCustomers.isNew}
        newLabel={newLabel}
        icon={UserPlus}
      />
      <AdminKpiCard
        title={t("metrics.purchasedCustomers.title")}
        value={data.purchasedThisMonth}
        locale={locale}
        comparison={monthComparison}
        change={purchased.change}
        isNew={purchased.isNew}
        newLabel={newLabel}
        icon={ShoppingCart}
      />
      <AdminKpiCard
        title={t("metrics.activeListings.title")}
        value={data.activeListings}
        locale={locale}
        comparison={t("metrics.activeListings.comparison")}
        icon={Package}
      />
    </div>
  );
}

export default async function AdminDashboardPage({
  params,
}: DashboardPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("Admin.dashboard");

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

      <Suspense fallback={<DashboardKpiSkeleton />}>
        <DashboardKpis locale={locale} />
      </Suspense>
    </section>
  );
}

