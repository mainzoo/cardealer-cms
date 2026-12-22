export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  ClassifiedStatus,
  CustomerStatus,
  ReservationStatus,
} from "@prisma/client";
import {
  Car,
  DollarSign,
  Package,
  Percent,
  ShoppingCart,
  UserPlus,
} from "lucide-react";
import { AdminKpiCard } from "@/components/admin/admin-kpi-card";
import {
  InventoryStatusCard,
  type InventoryBreakdownItem,
  type InventoryTone,
} from "@/components/admin/dashboard/inventory-status-card";
import {
  RecentCustomersCard,
  type RecentCustomerRow,
} from "@/components/admin/dashboard/recent-customers-card";
import {
  SalesAreaChart,
  type MonthlySalesPoint,
} from "@/components/admin/dashboard/sales-area-chart";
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

/**
 * Compradores con una venta cerrada dentro de la ventana: reservas
 * `COMPLETED` distintas por cliente.
 *
 * Contar `Customer.updatedAt` con estado `PURCHASED` inflaba el KPI cuando un
 * cliente recurrente abría una reserva nueva (solo cambia actividad, no una
 * compra). La evidencia real del cierre es la reserva completada, que escribe
 * el mismo `correlationId` que el `reservation_lifecycle` del cierre
 * (`COMPLETED`).
 */
async function countPurchasingCustomers(
  start: Date,
  end: Date,
): Promise<number> {
  const rows = await prisma.reservation.findMany({
    where: {
      status: ReservationStatus.COMPLETED,
      updatedAt: { gte: start, lt: end },
    },
    select: { customerId: true },
    distinct: ["customerId"],
  });

  return rows.length;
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
    soldRevenueThisMonth,
    soldRevenueLastMonth,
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
    countPurchasingCustomers(currentMonth.start, currentMonth.end),
    countPurchasingCustomers(previousMonth.start, previousMonth.end),
    prisma.classified.count({
      where: { status: ClassifiedStatus.LIVE },
    }),
    prisma.classified.aggregate({
      _sum: { price: true },
      where: {
        status: ClassifiedStatus.SOLD,
        updatedAt: { gte: currentMonth.start, lt: currentMonth.end },
      },
    }),
    prisma.classified.aggregate({
      _sum: { price: true },
      where: {
        status: ClassifiedStatus.SOLD,
        updatedAt: { gte: previousMonth.start, lt: previousMonth.end },
      },
    }),
  ]);

  const totalSalesThisMonth = soldRevenueThisMonth._sum.price ?? 0;
  const totalSalesLastMonth = soldRevenueLastMonth._sum.price ?? 0;

  // Tasa de conversión: compradores del mes sobre clientes nuevos del mes.
  const conversionRate =
    newCustomersThisMonth > 0
      ? (purchasedThisMonth / newCustomersThisMonth) * 100
      : 0;
  const previousConversionRate =
    newCustomersLastMonth > 0
      ? (purchasedLastMonth / newCustomersLastMonth) * 100
      : 0;

  return {
    soldThisMonth,
    soldLastMonth,
    newCustomersThisMonth,
    newCustomersLastMonth,
    purchasedThisMonth,
    purchasedLastMonth,
    activeListings,
    totalSalesThisMonth,
    totalSalesLastMonth,
    conversionRate,
    previousConversionRate,
  };
}

function getMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Serie de los últimos 12 meses (incluido el actual) con ventas e ingresos.
 */
async function getMonthlySalesChartData(
  locale: string,
): Promise<MonthlySalesPoint[]> {
  await connection();

  const now = new Date();
  const ranges = Array.from({ length: 12 }, (_, index) =>
    getMonthRange(index - 11, now),
  );

  const monthFormatter = new Intl.DateTimeFormat(locale, {
    month: "short",
    timeZone: "UTC",
  });

  const aggregates = await Promise.all(
    ranges.map((range) =>
      prisma.classified.aggregate({
        _sum: { price: true },
        _count: { _all: true },
        where: {
          status: ClassifiedStatus.SOLD,
          updatedAt: { gte: range.start, lt: range.end },
        },
      }),
    ),
  );

  return ranges.map((range, index) => {
    const aggregate = aggregates[index];

    return {
      monthKey: getMonthKey(range.start),
      label: monthFormatter.format(range.start),
      sales: aggregate?._sum.price ?? 0,
      count: aggregate?._count._all ?? 0,
    };
  });
}

/**
 * Distribución actual del inventario y últimas solicitudes de clientes.
 */
async function getDashboardOperationsData() {
  await connection();

  const [statusGroups, recentCustomers] = await Promise.all([
    prisma.classified.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.customer.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        firstname: true,
        lastname: true,
        email: true,
        status: true,
        createdAt: true,
        reservations: {
          take: 1,
          orderBy: [{ scheduledAt: "desc" }, { id: "desc" }],
          select: {
            scheduledAt: true,
            classified: { select: { title: true } },
          },
        },
      },
    }),
  ]);

  return { statusGroups, recentCustomers };
}

function DashboardKpiSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid animate-pulse grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, index) => (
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
  const sales = buildChange(
    data.totalSalesThisMonth,
    data.totalSalesLastMonth,
  );
  const newCustomers = buildChange(
    data.newCustomersThisMonth,
    data.newCustomersLastMonth,
  );
  const purchased = buildChange(
    data.purchasedThisMonth,
    data.purchasedLastMonth,
  );
  const conversion = buildChange(
    data.conversionRate,
    data.previousConversionRate,
  );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <AdminKpiCard
        title={t("metrics.sales.title")}
        value={data.totalSalesThisMonth}
        locale={locale}
        valueFormat="currency"
        comparison={monthComparison}
        change={sales.change}
        isNew={sales.isNew}
        newLabel={newLabel}
        icon={DollarSign}
      />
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
        title={t("metrics.conversionRate.title")}
        value={data.conversionRate}
        locale={locale}
        valueFormat="percentage"
        comparison={monthComparison}
        change={conversion.change}
        isNew={conversion.isNew}
        newLabel={newLabel}
        icon={Percent}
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

function DashboardOperationsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid animate-pulse grid-cols-1 gap-6 xl:grid-cols-3"
    >
      <div className="h-80 rounded-xl border border-border bg-card xl:col-span-2" />
      <div className="h-80 rounded-xl border border-border bg-card" />
      <div className="h-64 rounded-xl border border-border bg-card xl:col-span-3" />
    </div>
  );
}

/**
 * Bloques complementarios: tendencia de ventas, inventario y últimas
 * solicitudes. Se resuelven en paralelo detrás de su propio `<Suspense>`.
 */
async function DashboardOperations({ locale }: { locale: string }) {
  const t = await getTranslations("Admin.dashboard");
  const [chartData, operations] = await Promise.all([
    getMonthlySalesChartData(locale),
    getDashboardOperationsData(),
  ]);

  const countsByStatus = new Map(
    operations.statusGroups.map(
      (group) => [group.status, group._count._all] as const,
    ),
  );
  const totalListings = operations.statusGroups.reduce(
    (total, group) => total + group._count._all,
    0,
  );

  const inventorySource: {
    status: ClassifiedStatus;
    key: string;
    label: string;
    tone: InventoryTone;
  }[] = [
    {
      status: ClassifiedStatus.LIVE,
      key: "live",
      label: t("inventoryBreakdown.statuses.LIVE"),
      tone: "live",
    },
    {
      status: ClassifiedStatus.DRAFT,
      key: "draft",
      label: t("inventoryBreakdown.statuses.DRAFT"),
      tone: "draft",
    },
    {
      status: ClassifiedStatus.SOLD,
      key: "sold",
      label: t("inventoryBreakdown.statuses.SOLD"),
      tone: "sold",
    },
  ];

  const inventoryItems: InventoryBreakdownItem[] = inventorySource.map(
    (item) => {
      const count = countsByStatus.get(item.status) ?? 0;

      return {
        key: item.key,
        label: item.label,
        count,
        tone: item.tone,
        percentage: totalListings > 0 ? (count / totalListings) * 100 : 0,
      };
    },
  );

  const customerStatusLabels: Record<CustomerStatus, string> = {
    INTERESTED: t("recentCustomers.statuses.INTERESTED"),
    CONTACTED: t("recentCustomers.statuses.CONTACTED"),
    PURCHASED: t("recentCustomers.statuses.PURCHASED"),
    COLD: t("recentCustomers.statuses.COLD"),
  };

  const dateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
  });

  const recentRows: RecentCustomerRow[] = operations.recentCustomers.map(
    (customer) => {
      const reservation = customer.reservations[0] ?? null;

      return {
        id: customer.id,
        name: `${customer.firstname} ${customer.lastname}`.trim(),
        email: customer.email,
        vehicleTitle: reservation?.classified?.title ?? null,
        status: customer.status,
        statusLabel: customerStatusLabels[customer.status],
        dateLabel: dateFormatter.format(
          reservation?.scheduledAt ?? customer.createdAt,
        ),
      };
    },
  );

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <SalesAreaChart
        className="xl:col-span-2"
        data={chartData}
        locale={locale}
        title={t("chart.title")}
        description={t("chart.description")}
        emptyLabel={t("chart.empty")}
        seriesLabel={t("chart.series")}
        countLabel={t("chart.count")}
      />

      <InventoryStatusCard
        title={t("inventoryBreakdown.title")}
        description={t("inventoryBreakdown.description")}
        totalLabel={t("inventoryBreakdown.total", { total: totalListings })}
        locale={locale}
        items={inventoryItems}
      />

      <RecentCustomersCard
        className="xl:col-span-3"
        title={t("recentCustomers.title")}
        description={t("recentCustomers.description")}
        viewAllLabel={t("recentCustomers.viewAll")}
        viewClassifiedsLabel={t("recentCustomers.viewClassifieds")}
        emptyLabel={t("recentCustomers.empty")}
        unassignedVehicleLabel={t("recentCustomers.unassignedVehicle")}
        headers={{
          customer: t("recentCustomers.headers.customer"),
          vehicle: t("recentCustomers.headers.vehicle"),
          status: t("recentCustomers.headers.status"),
          date: t("recentCustomers.headers.date"),
        }}
        rows={recentRows}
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

      <Suspense fallback={<DashboardOperationsSkeleton />}>
        <DashboardOperations locale={locale} />
      </Suspense>
    </section>
  );
}

