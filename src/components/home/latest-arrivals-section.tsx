import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routes } from "@/config/routes";
import { ClassifiedCard } from "@/components/inventory/classified-card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import type { ClassifiedWithImages, Favourites } from "@/config/types";
import type { Locale } from "@/i18n/routing";

interface LatestArrivalsSectionProps {
  classifieds: ClassifiedWithImages[];
  favourites: Favourites | null;
  locale: Locale;
  isFallback?: boolean;
}

const controlClassName =
  "static left-auto right-auto top-auto translate-y-0 border-inventory-border bg-inventory text-inventory-foreground hover:border-mv-cyan hover:bg-mv-cyan hover:text-mv-black dark:border-inventory-border dark:bg-inventory dark:hover:border-mv-cyan dark:hover:bg-mv-cyan dark:hover:text-mv-black";

export async function LatestArrivalsSection({
  classifieds,
  favourites,
  locale,
  isFallback = false,
}: LatestArrivalsSectionProps) {
  if (!classifieds.length) return null;

  const t = await getTranslations({ locale, namespace: "LatestArrivals" });

  return (
    <Carousel
      aria-label={t("ariaLabel")}
      className="w-full"
      opts={{ align: "start", loop: false }}
    >
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <span className="inline-flex w-fit items-center rounded-full border border-mv-pink-dark/30 bg-mv-pink-lighter/60 px-3 py-1 text-xs font-semibold text-mv-pink-dark dark:border-mv-pink/40 dark:bg-mv-pink/15 dark:text-mv-pink">
            {isFallback ? t("badgeFallback") : t("badge")}
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-inventory-foreground sm:text-3xl">
            {t("title")}
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {isFallback ? t("subtitleFallback") : t("subtitle")}
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <Link
            href={routes.inventory}
            className="group inline-flex items-center gap-1.5 text-sm font-medium text-mv-cyan-dark transition-colors hover:text-mv-cyan dark:text-mv-cyan dark:hover:text-mv-cyan-light"
          >
            <span>{t("viewAll")}</span>
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <div className="flex items-center gap-2">
            <CarouselPrevious className={controlClassName} />
            <CarouselNext className={controlClassName} />
          </div>
        </div>
      </div>

      <div className="-my-2 py-2">
        <CarouselContent>
          {classifieds.map((classified) => (
            <CarouselItem
              key={classified.id}
              className="basis-full pt-2 pb-3 sm:basis-1/2 lg:basis-1/3 xl:basis-1/4"
            >
              <ClassifiedCard classified={classified} favourites={favourites} />
            </CarouselItem>
          ))}
        </CarouselContent>
      </div>
    </Carousel>
  );
}
