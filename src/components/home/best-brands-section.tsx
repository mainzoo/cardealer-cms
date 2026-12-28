import { Link } from "@/i18n/navigation";
import { ArrowRight } from "lucide-react";
import { routes } from "@/config/routes";
import { BrandLogo } from "@/components/shared/brand-logo";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { getTranslations } from "next-intl/server";

interface BestBrandsSectionProps {
  brands: {
    id: number;
    name: string;
    image: string;
    _count: {
      classifieds: number;
    };
  }[];
}

export async function BestBrandsSection({ brands }: BestBrandsSectionProps) {
  if (!brands.length) return null;
  const t = await getTranslations("BestBrands");

  return (
    <Carousel
      aria-label={t("ariaLabel")}
      className="w-full"
      opts={{ align: "start", loop: false }}
    >
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {t("title")}
        </h2>
        <div className="flex items-center justify-between gap-4 sm:justify-end">
          {/* Mobile/Tablet View All - hidden on desktop */}
          <Link
            href={routes.inventory}
            className="lg:hidden group inline-flex items-center gap-1.5 text-sm font-medium text-brand-primary-dark transition-colors hover:text-brand-primary dark:text-brand-primary dark:hover:text-brand-primary-light"
          >
            <span>{t("viewAll")}</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <div className="flex items-center gap-2">
            <CarouselPrevious className="static left-auto top-auto translate-y-0 border-brands-border bg-brands text-brands-foreground hover:border-brand-primary hover:bg-brand-primary hover:text-brand-dark dark:border-brands-border dark:bg-brands dark:hover:border-brand-primary dark:hover:bg-brand-primary dark:hover:text-brand-dark" />
            <CarouselNext className="static right-auto top-auto translate-y-0 border-brands-border bg-brands text-brands-foreground hover:border-brand-primary hover:bg-brand-primary hover:text-brand-dark dark:border-brands-border dark:bg-brands dark:hover:border-brand-primary dark:hover:bg-brand-primary dark:hover:text-brand-dark" />
          </div>
        </div>
      </div>

      <div className="-my-2 py-2">
        <CarouselContent>
          {brands.map((brand) => {
            const count = brand._count.classifieds;

            return (
              <CarouselItem
                key={brand.id}
                className="basis-1/2 pt-2 pb-3 sm:basis-1/3 md:basis-1/4 lg:basis-1/6"
              >
                <Link
                  href={`${routes.inventory}?make=${brand.id}`}
                  className="group flex h-full flex-col items-center justify-between gap-4 rounded-2xl border border-brands-border bg-brands text-brands-foreground p-5 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-brand-secondary hover:shadow-lg hover:shadow-brand-secondary/15 dark:hover:border-brand-secondary dark:hover:shadow-brand-secondary/15"
                >
                  <div className="flex h-16 w-full items-center justify-center rounded-xl border border-brands-border bg-brand-light-muted/80 p-3 shadow-inner transition-transform duration-300 group-hover:scale-105 dark:bg-brand-dark-muted/60">
                    <BrandLogo
                      name={brand.name}
                      image={brand.image}
                      className="h-full w-full"
                    />
                  </div>

                  <div className="flex flex-col items-center gap-1">
                    <span className="line-clamp-1 font-bold text-brands-foreground transition-colors group-hover:text-brand-primary-dark dark:group-hover:text-brand-primary">
                      {brand.name}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-brand-secondary-lighter px-2.5 py-0.5 text-xs font-medium text-brand-dark dark:bg-brand-secondary/20 dark:text-brand-secondary-light">
                      {t("vehicleCount", { count })}
                    </span>
                  </div>
                </Link>
              </CarouselItem>
            );
          })}
        </CarouselContent>
      </div>

      {/* Desktop View All - below CarouselContent, right aligned */}
      <div className="hidden lg:block mt-6 text-right">
        <Link
          href={routes.inventory}
          className="group inline-flex items-center gap-1.5 text-sm font-medium text-brand-primary-dark transition-colors hover:text-brand-primary dark:text-brand-primary dark:hover:text-brand-primary-light"
        >
          <span>{t("viewAll")}</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
    </Carousel>
  );
}