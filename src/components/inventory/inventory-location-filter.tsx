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
      className="flex items-center gap-1 border border-inventory-border bg-inventory p-1 rounded-xl"
    >
      <button
        type="button"
        onClick={() => handleLocationChange("all")}
        aria-pressed={activeSlug === "all"}
        className={`border px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
          activeSlug === "all"
            ? "border-brand-primary bg-brand-primary text-brand-dark font-semibold shadow-xs hover:bg-brand-primary-light dark:border-brand-primary dark:bg-brand-primary dark:text-brand-dark dark:hover:bg-brand-primary-light"
            : "border-inventory-border bg-inventory text-inventory-foreground hover:border-brand-primary hover:bg-brand-primary-lighter/40 dark:border-inventory-border dark:bg-inventory dark:hover:border-brand-primary dark:hover:bg-brand-primary-dark/25"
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
          className={`border px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
            activeSlug === loc.slug
              ? "border-brand-primary bg-brand-primary text-brand-dark font-semibold shadow-xs hover:bg-brand-primary-light dark:border-brand-primary dark:bg-brand-primary dark:text-brand-dark dark:hover:bg-brand-primary-light"
              : "border-inventory-border bg-inventory text-inventory-foreground hover:border-brand-primary hover:bg-brand-primary-lighter/40 dark:border-inventory-border dark:bg-inventory dark:hover:border-brand-primary dark:hover:bg-brand-primary-dark/25"
          }`}
        >
          {loc.name}
        </button>
      ))}
    </div>
  );
}
