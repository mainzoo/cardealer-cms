"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { MapPin, ExternalLink } from "lucide-react";
import type { ActiveLocation } from "@/config/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface LocationMapPhoneProps {
  locations: ActiveLocation[];
}

export function LocationMapPhone({ locations }: LocationMapPhoneProps) {
  const t = useTranslations("Contact");
  const [selectedId, setSelectedId] = useState<string>(
    locations[0]?.id ? String(locations[0].id) : ""
  );

  const selectedLocation =
    locations.find((loc) => String(loc.id) === selectedId) || locations[0];

  const mapAddress = selectedLocation
    ? [
        selectedLocation.address,
        `${selectedLocation.city}, ${selectedLocation.state} ${selectedLocation.zipCode ?? ""}`.trim(),
        selectedLocation.country,
      ].join(", ")
    : "";

  const mapQuery = selectedLocation?.latitude && selectedLocation?.longitude
    ? `${selectedLocation.latitude},${selectedLocation.longitude}`
    : encodeURIComponent(mapAddress);

  const mapEmbedUrl = `https://maps.google.com/maps?q=${mapQuery}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  const mapsExternalUrl = selectedLocation?.latitude && selectedLocation?.longitude
    ? `https://www.google.com/maps/search/?api=1&query=${selectedLocation.latitude},${selectedLocation.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapAddress)}`;

  return (
    <div className="flex flex-col items-center w-full max-w-[310px] sm:max-w-[330px] mx-auto gap-3">
      {locations.length > 1 ? (
        <div className="w-full">
          <label
            htmlFor="showroom-location"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
          >
            <MapPin className="h-3.5 w-3.5 text-primary" />
            <span>{t("selectShowroom")}</span>
          </label>
          <Select
            value={selectedId}
            onValueChange={(val) => {
              if (val) setSelectedId(val);
            }}
          >
            <SelectTrigger
              id="showroom-location"
              className="w-full bg-card shadow-sm"
            >
              <SelectValue placeholder={t("selectShowroomPlaceholder")}>
                {selectedLocation
                  ? `${selectedLocation.name} — ${selectedLocation.city}, ${selectedLocation.state}`
                  : t("selectShowroomPlaceholder")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {locations.map((loc) => (
                <SelectItem key={loc.id} value={String(loc.id)}>
                  {loc.name} — {loc.city}, {loc.state}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : selectedLocation ? (
        <div className="w-full flex items-center justify-between px-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 font-medium">
            <MapPin className="h-3.5 w-3.5 text-primary" />
            {t("showroomName", { name: selectedLocation.name })}
          </span>
        </div>
      ) : null}

      {/* Samsung Galaxy S26 Frame */}
      <div className="relative w-full aspect-[9/19.5] rounded-[2.2rem] border-[6px] border-zinc-800 dark:border-zinc-700 ring-1 ring-border/60 bg-zinc-950 shadow-2xl overflow-hidden flex flex-col">
        {/* Hardware side buttons decoration */}
        <div className="absolute -right-[8px] top-24 w-[3px] h-12 bg-zinc-700 rounded-l-sm" />
        <div className="absolute -right-[8px] top-40 w-[3px] h-12 bg-zinc-700 rounded-l-sm" />
        <div className="absolute -left-[8px] top-32 w-[3px] h-16 bg-zinc-700 rounded-r-sm" />

        {/* One UI Status Bar / Header */}
        <div className="relative z-10 flex items-center justify-between bg-zinc-950 px-4 py-3 text-white border-b border-zinc-800/80">
          {/* Punch-hole camera centered */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full bg-zinc-900 ring-1 ring-zinc-700" />

          <div className="flex items-center gap-2 truncate pr-3">
            <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="font-heading text-[11px] font-semibold uppercase tracking-wider truncate text-zinc-200">
              {selectedLocation
                ? t("findUsAt", { name: selectedLocation.name })
                : t("findUs")}
            </span>
          </div>
          {selectedLocation ? (
            <a
              href={mapsExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:text-primary/90 underline underline-offset-4 shrink-0 transition-colors"
              aria-label={t("mapsLinkLabel", { name: selectedLocation.name })}
            >
              <span>{t("mapsLabel")}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : null}
        </div>

        {/* Screen Area with Map */}
        <div className="relative flex-1 w-full bg-muted">
          {selectedLocation ? (
            <iframe
              key={selectedLocation.id}
              src={mapEmbedUrl}
              className="absolute inset-0 h-full w-full border-0 bg-muted transition-opacity duration-300"
              allowFullScreen={false}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              title={t("mapTitle", { name: selectedLocation.name })}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-muted p-6 text-center text-sm text-muted-foreground">
              {t("noLocations")}
            </div>
          )}
        </div>

        {/* Bottom Home Indicator Bar */}
        <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-32 h-1 bg-zinc-700/60 rounded-full pointer-events-none" />
      </div>
    </div>
  );
}
