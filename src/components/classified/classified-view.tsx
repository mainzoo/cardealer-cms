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
  const specs = [
    { l: "Year", i: <Calendar className="size-4" />, v: classified.year },
    { l: "Mileage", i: <GaugeCircle className="size-4" />, v: `${classified.odoReading.toLocaleString()} ${classified.odoUnit.toLowerCase()}` },
    { l: "Trans", i: <Cog className="size-4" />, v: classified.transmission.toLowerCase() },
    { l: "Fuel", i: <Fuel className="size-4" />, v: classified.fuelType.toLowerCase() },
    { l: "Body", i: <Car className="size-4" />, v: classified.bodyType.toLowerCase() },
    { l: "Drive", i: <Compass className="size-4" />, v: classified.drivetrain.toLowerCase() },
    { l: "Color", i: <Paintbrush className="size-4" />, v: classified.color.toLowerCase() },
    { l: "Doors", i: <DoorClosed className="size-4" />, v: classified.doors },
    { l: "Seats", i: <Users className="size-4" />, v: classified.seats },
  ];
  const isFav = favourites?.ids.includes(classified.id) ?? false;
  const locationPhones = classified.location
    ? dedupeLocationPhones(parseLocationPhones(classified.location.phones))
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 flex flex-col gap-8">
        <ClassifiedCarousel images={classified.images} title={classified.title} />
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm">
          <h2 className="text-xl font-bold tracking-tight">Specs</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
            {specs.map((s, idx) => (
              <div key={idx} className="flex flex-col gap-1 rounded-lg border bg-muted/30 p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  {s.i}<span>{s.l}</span>
                </div>
                <span className="text-sm font-semibold capitalize text-foreground truncate">{s.v}</span>
              </div>
            ))}
          </div>
        </div>
        {classified.description && (
          <div className="flex flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm">
            <h2 className="text-xl font-bold tracking-tight">Description</h2>
            <div className="prose prose-neutral dark:prose-invert max-w-none text-sm text-muted-foreground leading-relaxed">
              <HTMLParser html={classified.description} />
            </div>
          </div>
        )}
      </div>
      <div className="lg:col-span-5 flex flex-col gap-6 sticky top-6">
        <div className="flex flex-col gap-6 rounded-xl border bg-card p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-primary/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-primary">
                  {classified.make.name}
                </span>
                {classified.modelVariant && (
                  <span className="rounded-md bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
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
          <div className="flex items-baseline justify-between border-y py-4">
            <span className="text-sm font-medium text-muted-foreground">Price</span>
            <span className="text-3xl font-extrabold text-primary">${classified.price.toLocaleString()}</span>
          </div>
          <div className="flex flex-col gap-3">
            <Button size="lg" className="w-full font-semibold" render={<Link href={`/inventory/${classified.slug}/reserve`} />}>
              Reserve
            </Button>
            <Button variant="outline" size="lg" className="w-full font-semibold" render={<Link href={`/inventory/${classified.slug}/enquire`} />}>
              Enquire
            </Button>
          </div>
          <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4 mt-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="size-5 text-primary" />
              <span>Certified Quality</span>
            </div>
            <p className="text-xs text-muted-foreground">Inspected & verified history.</p>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pt-2 border-t gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium uppercase">
                <MapPin className="size-3.5 text-muted-foreground shrink-0" />
                {classified.location ? classified.location.name : "Showroom Location"}
              </span>
              {locationPhones.length > 0 ? (
                <div className="flex flex-col gap-1.5 items-start sm:items-end">
                  {locationPhones.map((phone) => {
                    const cleanPhone = phone.number.replace(/\D/g, "");
                    return (
                      <a
                        key={`${phone.label}-${cleanPhone}`}
                        href={`tel:${cleanPhone}`}
                        className="flex items-center gap-1.5 text-primary font-semibold hover:underline"
                      >
                        <Phone className="size-3 shrink-0" />
                        <span className="text-[11px] text-muted-foreground font-normal">({phone.label}):</span>
                        <span>{phone.number}</span>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <span className="text-muted-foreground text-xs">No direct phone</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
