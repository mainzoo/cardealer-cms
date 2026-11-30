"use client";

import { useQueryState, parseAsString } from "nuqs";
import { useTranslations } from "next-intl";
import type { ActiveLocation } from "@/config/types";

interface InventoryLocationFilterProps {
  locations: ActiveLocation[];
  currentSlug: string;
}

export function InventoryLocationFilter({
  locations,
  currentSlug,
}: InventoryLocationFilterProps) {
  const t = useTranslations("Filters");
  const tCommon = useTranslations("Common");
  const [location, setLocation] = useQueryState(
    "location",
    parseAsString.withDefault("all").withOptions({ shallow: false })
  );

  const activeSlug = location || currentSlug || "all";

  const handleLocationChange = (slug: string) => {
    setLocation(slug === "all" ? null : slug);
  };

  return (
    <div
      role="group"
      aria-label={t("locationFilter")}
      className="flex items-center gap-1 bg-muted p-1 rounded-xl"
    >
      <button
        type="button"
        onClick={() => handleLocationChange("all")}
        aria-pressed={activeSlug === "all"}
        className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
          activeSlug === "all"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        {tCommon("allLocations")}
      </button>
      {locations.map((loc) => (
        <button
          key={loc.id}
          type="button"
          onClick={() => handleLocationChange(loc.slug)}
          aria-pressed={activeSlug === loc.slug}
          className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
            activeSlug === loc.slug
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {loc.name}
        </button>
      ))}
    </div>
  );
}
