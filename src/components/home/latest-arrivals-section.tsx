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
  "static left-auto right-auto top-auto translate-y-0 border-inventory-border bg-inventory text-inventory-foreground hover:border-brand-primary hover:bg-brand-primary hover:text-brand-dark dark:border-inventory-border dark:bg-inventory dark:hover:border-brand-primary dark:hover:bg-brand-primary dark:hover:text-brand-dark";

const viewAllLinkClassName =
  "group inline-flex items-center gap-1.5 text-sm font-medium text-brand-primary-dark transition-colors hover:text-brand-primary dark:text-brand-primary dark:hover:text-brand-primary-light";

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
          <span className="inline-flex w-fit items-center rounded-full border border-brand-secondary-dark/30 bg-brand-secondary-lighter/60 px-3 py-1 text-xs font-semibold text-brand-secondary-dark dark:border-brand-secondary/40 dark:bg-brand-secondary/15 dark:text-brand-secondary">
            {isFallback ? t("badgeFallback") : t("badge")}
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-inventory-foreground sm:text-3xl">
            {t("title")}
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {isFallback ? t("subtitleFallback") : t("subtitle")}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2">
          <CarouselPrevious className={controlClassName} />
          <CarouselNext className={controlClassName} />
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

      <div className="mt-6 flex justify-start lg:justify-end">
        <Link href={routes.inventory} className={viewAllLinkClassName}>
          <span>{t("viewAll")}</span>
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
    </Carousel>
  );
}