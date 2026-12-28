export const instant = false;

import { Suspense } from "react";
import { connection } from "next/server";
import { Heart } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getSourceId } from "@/lib/source-id";
import { getValidFavouriteIds } from "@/lib/favourites";
import { prisma } from "@/lib/prisma";
import { ClassifiedsList } from "@/components/inventory/classifieds-list";
import { ClassifiedsSkeletonGrid } from "@/components/shared/classifieds-skeleton-grid";
import { Favourites } from "@/config/types";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { routes } from "@/config/routes";

const fetchFavouritesData = async (ids: number[]) => {
  return prisma.classified.findMany({
    where: {
      id: { in: ids },
      status: "LIVE",
    },
    include: {
      images: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

async function FavouritesResults() {
  await connection();
  const t = await getTranslations("Favourites");
  const sourceId = await getSourceId();
  const validIds = sourceId ? await getValidFavouriteIds(sourceId) : [];
  const favourites: Favourites = { ids: validIds };
  
  if (favourites.ids.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-inventory-border bg-inventory text-inventory-foreground p-10 text-center shadow-xs">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full border border-brand-secondary-dark/25 bg-brand-secondary-lighter/50 text-brand-secondary-dark dark:border-brand-secondary/35 dark:bg-brand-secondary/15 dark:text-brand-secondary">
          <Heart className="size-6" />
        </div>
        <p className="text-inventory-foreground font-bold">{t("empty")}</p>
        <Button
          nativeButton={false}
          render={<Link href={routes.home} />}
          className="bg-brand-primary text-brand-dark font-semibold hover:bg-brand-primary-light shadow-md shadow-brand-primary/20"
        >
          {t("exploreInventory")}
        </Button>
      </div>
    );
  }

  const classifieds = await fetchFavouritesData(validIds);

  return <ClassifiedsList classifieds={classifieds} favourites={favourites} />;
}

export default async function FavouritesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Favourites");

  return (
    <div className="mx-auto flex flex-col gap-6 w-full max-w-screen-2xl px-4 sm:px-6 lg:px-8 pt-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-inventory-foreground">{t("title")}</h1>
        <p className="text-inventory-foreground/80">{t("subtitle")}</p>
      </div>

      <Suspense fallback={<ClassifiedsSkeletonGrid count={8} />}>
        <FavouritesResults />
      </Suspense>
    </div>
  );
}
