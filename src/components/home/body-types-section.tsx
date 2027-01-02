import React from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRight } from "lucide-react";
import { TbCarSuv, TbTruck, TbCar4Wd, TbCar } from "react-icons/tb";
import { MdAirportShuttle, MdTimeToLeave } from "react-icons/md";
import { routes } from "@/config/routes";
import { BODY_TYPES } from "@/config/classified-enums";
import type { BodyType } from "@prisma/client";
import { getTranslations } from "next-intl/server";

interface BodyTypesSectionProps {
  bodyTypeCounts: { bodyType: BodyType; _count: { _all: number } }[];
}

const bodyTypeTranslationKeys = {
  SUV: "suv",
  TRUCK: "truck",
  COUPE: "coupe",
  CONVERTIBLE: "convertible",
  HATCHBACK: "hatchback",
  WAGON: "wagon",
  VAN: "van",
  MINIVAN: "minivan",
  SEDAN: "sedan",
} as const satisfies Record<BodyType, string>;

const getBodyTypeIcon = (type: BodyType) => {
  switch (type) {
    case "SUV":
      return <TbCarSuv className="h-7 w-7 text-brand-primary-dark dark:text-brand-primary" />;
    case "TRUCK":
      return <TbTruck className="h-7 w-7 text-brand-primary-dark dark:text-brand-primary" />;
    case "COUPE":
    case "CONVERTIBLE":
      return <MdTimeToLeave className="h-7 w-7 text-brand-primary-dark dark:text-brand-primary" />;
    case "HATCHBACK":
    case "WAGON":
      return <TbCar4Wd className="h-7 w-7 text-brand-primary-dark dark:text-brand-primary" />;
    case "VAN":
    case "MINIVAN":
      return <MdAirportShuttle className="h-7 w-7 text-brand-primary-dark dark:text-brand-primary" />;
    case "SEDAN":
    default:
      return <TbCar className="h-7 w-7 text-brand-primary-dark dark:text-brand-primary" />;
  }
};

export async function BodyTypesSection({ bodyTypeCounts }: BodyTypesSectionProps) {
  const t = await getTranslations("BodyTypes");
  const countMap = new Map(
    bodyTypeCounts.map((item) => [item.bodyType, item._count._all])
  );

  const availableBodyTypes = BODY_TYPES.map((type) => ({
    type: type as BodyType,
    count: countMap.get(type as BodyType) ?? 0,
  })).filter((item) => item.count > 0);

  if (availableBodyTypes.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {t("title")}
        </h2>
        <Link
          href={routes.inventory}
          className="group inline-flex items-center gap-1.5 text-sm font-medium text-brand-primary-dark transition-colors hover:text-brand-primary dark:text-brand-primary dark:hover:text-brand-primary-light"
        >
          <span>{t("viewAll")}</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {availableBodyTypes.map(({ type, count }) => (
          <Link
            key={type}
            href={`${routes.inventory}?bodyType=${type}`}
            className="group flex flex-col items-center justify-center gap-3 rounded-2xl border border-body-types-border bg-body-types text-body-types-foreground p-6 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-brand-primary hover:shadow-lg hover:shadow-brand-primary/15 dark:hover:border-brand-secondary dark:hover:shadow-brand-secondary/15"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-primary-lighter/50 transition-colors group-hover:bg-brand-primary-light/60 dark:bg-brand-primary-dark/25 dark:group-hover:bg-brand-primary-dark/45">
              {getBodyTypeIcon(type)}
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-body-types-foreground transition-colors group-hover:text-brand-primary-dark dark:group-hover:text-brand-primary">
                {t(bodyTypeTranslationKeys[type])}
              </span>
              <span className="text-xs text-muted-foreground">
                {t("listingsCount", { count })}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

