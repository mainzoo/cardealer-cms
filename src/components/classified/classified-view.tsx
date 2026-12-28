"use client";

import { ClassifiedWithImages, Favourites } from "@/config/types";
import { ClassifiedCarousel } from "./classified-carousel";
import { HTMLParser } from "@/components/shared/html-parser";
import { FavouriteButton } from "@/components/inventory/favourite-button";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  GaugeCircle,
  Cog,
  Fuel,
  Paintbrush,
  Calendar,
  Car,
  Compass,
  DoorClosed,
  Users,
  ShieldCheck,
  Phone,
  MapPin,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { translateVehicleValue } from "@/lib/vehicle-value-label";
import type { Location } from "@prisma/client";
import {
  dedupeLocationPhones,
  parseLocationPhones,
} from "@/lib/location-phones";

interface Props {
  classified: ClassifiedWithImages & {
    make: { name: string };
    model: { name: string };
    modelVariant?: { name: string } | null;
    location?: Location | null;
  };
  favourites: Favourites | null;
}

export function ClassifiedView({ classified, favourites }: Props) {
  const t = useTranslations("ClassifiedDetail");
  const tValues = useTranslations("VehicleValues");
  const specs = [
    { l: t("year"), i: <Calendar className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: classified.year },
    { l: t("mileage"), i: <GaugeCircle className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: `${classified.odoReading.toLocaleString()} ${translateVehicleValue(classified.odoUnit, tValues)}` },
    { l: t("transmission"), i: <Cog className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: translateVehicleValue(classified.transmission, tValues) },
    { l: t("fuel"), i: <Fuel className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: translateVehicleValue(classified.fuelType, tValues) },
    { l: t("body"), i: <Car className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: translateVehicleValue(classified.bodyType, tValues) },
    { l: t("drivetrain"), i: <Compass className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: translateVehicleValue(classified.drivetrain, tValues) },
    { l: t("color"), i: <Paintbrush className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: translateVehicleValue(classified.color, tValues) },
    { l: t("doors"), i: <DoorClosed className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: classified.doors },
    { l: t("seats"), i: <Users className="size-4 text-brand-primary-dark dark:text-brand-primary" />, v: classified.seats },
  ];
  const isFav = favourites?.ids.includes(classified.id) ?? false;
  const locationPhones = classified.location
    ? dedupeLocationPhones(parseLocationPhones(classified.location.phones))
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 flex flex-col gap-8">
        <ClassifiedCarousel images={classified.images} title={classified.title} />
        <div className="flex flex-col gap-4 rounded-2xl border border-inventory-border bg-inventory text-inventory-foreground p-6 shadow-sm">
          <h2 className="text-xl font-bold tracking-tight">{t("specs")}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
            {specs.map((s, idx) => (
              <div key={idx} className="flex flex-col gap-1 rounded-xl border border-inventory-border bg-brand-light-muted/60 dark:bg-brand-dark-soft/80 transition-colors hover:border-brand-primary-dark dark:hover:border-brand-primary p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  {s.i}<span>{s.l}</span>
                </div>
                <span className="text-sm font-semibold capitalize text-inventory-foreground truncate">{s.v}</span>
              </div>
            ))}
          </div>
        </div>
        {classified.description && (
          <div className="flex flex-col gap-4 rounded-2xl border border-inventory-border bg-inventory text-inventory-foreground p-6 shadow-sm">
            <h2 className="text-xl font-bold tracking-tight">{t("description")}</h2>
            <div className="prose prose-neutral dark:prose-invert max-w-none text-sm text-muted-foreground leading-relaxed">
              <HTMLParser html={classified.description} />
            </div>
          </div>
        )}
      </div>
      <div className="lg:col-span-5 flex flex-col gap-6 sticky top-6">
        <div className="flex flex-col gap-6 rounded-2xl border border-inventory-border bg-inventory text-inventory-foreground p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-brand-secondary-dark/30 bg-brand-secondary-lighter/60 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-brand-secondary-dark dark:border-brand-secondary/40 dark:bg-brand-secondary/15 dark:text-brand-secondary">
                  {classified.make.name}
                </span>
                {classified.modelVariant && (
                  <span className="rounded-md border border-brand-primary-dark/30 bg-brand-primary-lighter/60 px-2.5 py-0.5 text-xs font-medium text-brand-primary-dark dark:border-brand-primary/40 dark:bg-brand-primary/15 dark:text-brand-primary">
                    {classified.modelVariant.name}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight">
                {classified.title || `${classified.year} ${classified.make.name} ${classified.model.name}`}
              </h1>
            </div>
            <FavouriteButton classifiedId={classified.id} isFavourite={isFav} />
          </div>
          <div className="flex items-baseline justify-between gap-3 border-y border-inventory-border py-4">
            <span className="text-sm font-medium text-muted-foreground">{t("price")}</span>
            <span className="inline-flex items-center rounded-xl bg-brand-primary px-3.5 py-1.5 text-2xl sm:text-3xl font-extrabold text-brand-dark shadow-xs">${classified.price.toLocaleString()}</span>
          </div>
          <div className="flex flex-col gap-3">
            <Button size="lg" className="w-full font-semibold bg-brand-primary text-brand-dark hover:bg-brand-primary-light shadow-md shadow-brand-primary/20" render={<Link href={`/inventory/${classified.slug}/reserve`} />}>
              {t("reserve")}
            </Button>
            <Button variant="outline" size="lg" className="w-full font-semibold border-brand-primary-dark/50 bg-transparent text-brand-primary-dark hover:bg-brand-primary-lighter/40 dark:border-brand-primary/50 dark:bg-transparent dark:text-brand-primary dark:hover:bg-brand-primary/15" render={<Link href={`/inventory/${classified.slug}/enquire`} />}>
              {t("enquire")}
            </Button>
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-inventory-border bg-brand-light-muted/60 dark:bg-brand-dark-soft/80 p-4 mt-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="size-5 text-brand-primary-dark dark:text-brand-primary" />
              <span>{t("certifiedQuality")}</span>
            </div>
            <p className="text-xs text-muted-foreground">{t("inspectedHistory")}</p>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pt-2 border-t border-inventory-border gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium uppercase">
                <MapPin className="size-3.5 text-muted-foreground shrink-0" />
                {classified.location ? classified.location.name : t("showroomLocation")}
              </span>
              {locationPhones.length > 0 ? (
                <div className="flex flex-col gap-1.5 items-start sm:items-end">
                  {locationPhones.map((phone) => {
                    const cleanPhone = phone.number.replace(/\D/g, "");
                    return (
                      <a
                        key={`${phone.label}-${cleanPhone}`}
                        href={`tel:${cleanPhone}`}
                        className="flex items-center gap-1.5 text-brand-primary-dark dark:text-brand-primary font-semibold hover:underline"
                      >
                        <Phone className="size-3 shrink-0" />
                        <span className="text-[11px] text-muted-foreground font-normal">({phone.label}):</span>
                        <span>{phone.number}</span>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <span className="text-muted-foreground text-xs">{t("noDirectPhone")}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
