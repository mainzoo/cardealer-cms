export const instant = false;

import React from "react";
import { connection } from "next/server";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { prisma } from "@/lib/prisma";
import { getSourceId } from "@/lib/source-id";
import { getValidFavouriteIds } from "@/lib/favourites";
import { getActiveLocations } from "@/lib/locations";
import { aiSmartSearchAction } from "@/app/actions/smart-search.action";
import { getRecentArrivalsCutoff } from "@/lib/latest-arrivals";
import { SmartSearchSection } from "@/components/home/smart-search-section";
import { WelcomeBannerSection } from "@/components/home/welcome-banner-section";
import { InventoryStatsSection } from "@/components/home/inventory-stats-section";
import { BodyTypesSection } from "@/components/home/body-types-section";
import { BestBrandsSection } from "@/components/home/best-brands-section";
import { LatestArrivalsSection } from "@/components/home/latest-arrivals-section";
import { FeaturesSection } from "@/components/home/features-section";
import { Favourites } from "@/config/types";

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actionLocale = hasLocale(routing.locales, locale)
    ? locale
    : routing.defaultLocale;
  await connection();

  const [makes, models, ranges, sourceId, bodyTypeCounts, topBrands, totalStockCount, locations] = await Promise.all([
    prisma.make.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.model.findMany({ select: { id: true, name: true, makeId: true }, orderBy: { name: "asc" } }),
    prisma.classified.aggregate({
      where: { status: "LIVE" },
      _min: { price: true },
      _max: { price: true },
    }),
    getSourceId(),
    prisma.classified.groupBy({
      by: ["bodyType"],
      where: { status: "LIVE" },
      _count: { _all: true },
    }),
    prisma.make.findMany({
      where: {
        classifieds: {
          some: { status: "LIVE" },
        },
      },
      select: {
        id: true,
        name: true,
        image: true,
        _count: {
          select: {
            classifieds: {
              where: { status: "LIVE" },
            },
          },
        },
      },
      orderBy: {
        classifieds: {
          _count: "desc",
        },
      },
    }),
    prisma.classified.count({
      where: { status: "LIVE" },
    }),
    getActiveLocations(),
  ]);

  const validIds = sourceId ? await getValidFavouriteIds(sourceId) : [];
  const favourites: Favourites = { ids: validIds };

  const fifteenDaysAgo = getRecentArrivalsCutoff();
  const recentArrivals = await prisma.classified.findMany({
    where: {
      status: "LIVE",
      createdAt: { gte: fifteenDaysAgo },
    },
    include: { images: true },
    orderBy: { createdAt: "desc" },
    take: 12,
  });

  const isLatestArrivalsFallback = recentArrivals.length < 4;
  const latestArrivals = isLatestArrivalsFallback
    ? await prisma.classified.findMany({
        where: { status: "LIVE" },
        include: { images: true },
        orderBy: { createdAt: "desc" },
        take: 12,
      })
    : recentArrivals;

  const initialData = await aiSmartSearchAction("", {}, actionLocale);

  const taxonomies = {
    makes,
    models,
    ranges: {
      minPrice: ranges._min.price ?? 0,
      maxPrice: ranges._max.price ?? 150000,
    },
  };

  return (
    <div className="flex flex-col gap-16 w-full">
      {/* 1. Welcome Banner Section */}
      <WelcomeBannerSection />

      <div className="flex flex-col gap-16 mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        {/* 2. Smart Search Section */}
        <SmartSearchSection taxonomies={taxonomies} initialData={initialData} favourites={favourites} locations={locations} />

        {/* 3. Inventory Stats Section */}
        <InventoryStatsSection totalStockCount={totalStockCount} />

        {/* 4. Body Types Section */}
        <BodyTypesSection bodyTypeCounts={bodyTypeCounts} />

        {/* 5. Best Brands Section */}
        <BestBrandsSection brands={topBrands} />

        {/* 6. Latest Arrivals Section */}
        <LatestArrivalsSection
          classifieds={latestArrivals}
          favourites={favourites}
          locale={actionLocale}
          isFallback={isLatestArrivalsFallback}
        />

        {/* 7. Features Grid */}
        <FeaturesSection />
      </div>
    </div>
  );
}





