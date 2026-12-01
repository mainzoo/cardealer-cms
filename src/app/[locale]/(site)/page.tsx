export const instant = false;

import React from "react";
import { connection } from "next/server";
import { ShieldCheck, Zap, Sparkles } from "lucide-react";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { prisma } from "@/lib/prisma";
import { getSourceId } from "@/lib/source-id";
import { getValidFavouriteIds } from "@/lib/favourites";
import { getActiveLocations } from "@/lib/locations";
import { aiSmartSearchAction } from "@/app/actions/smart-search.action";
import { SmartSearchSection } from "@/components/home/smart-search-section";
import { WelcomeBannerSection } from "@/components/home/welcome-banner-section";
import { InventoryStatsSection } from "@/components/home/inventory-stats-section";
import { BodyTypesSection } from "@/components/home/body-types-section";
import { BestBrandsSection } from "@/components/home/best-brands-section";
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

        {/* 6. Features Grid */}
        <section className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="flex flex-col gap-3 rounded-2xl border border-border/50 bg-card p-6 shadow-sm transition-all hover:border-primary/50">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Verified Quality</h3>
            <p className="text-sm text-muted-foreground">
              Every vehicle in our catalog undergoes rigorous multi-point inspection to ensure absolute peace of mind.
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-border/50 bg-card p-6 shadow-sm transition-all hover:border-primary/50">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Zap className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">AI-Powered Insights</h3>
            <p className="text-sm text-muted-foreground">
              Leverage advanced AI features to get smart recommendations, valuation summaries, and vehicle comparisons instantly.
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-border/50 bg-card p-6 shadow-sm transition-all hover:border-primary/50">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Seamless Process</h3>
            <p className="text-sm text-muted-foreground">
              Save your favourite cars, compare specs, and contact our team seamlessly with just a few clicks.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}





