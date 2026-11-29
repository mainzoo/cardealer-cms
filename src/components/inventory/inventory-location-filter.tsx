"use client";

import { useQueryState, parseAsString } from "nuqs";
import type { ActiveLocation } from "@/lib/locations";

interface InventoryLocationFilterProps {
  locations: ActiveLocation[];
  currentSlug: string;
}

export function InventoryLocationFilter({
  locations,
  currentSlug,
}: InventoryLocationFilterProps) {
  const [location, setLocation] = useQueryState(
    "location",
    parseAsString.withDefault("all").withOptions({ shallow: false })
  );

  const activeSlug = location || currentSlug || "all";

  const handleLocationChange = (slug: string) => {
    setLocation(slug === "all" ? null : slug);
  };

  return (
    <div className="flex items-center gap-1 bg-muted p-1 rounded-xl">
      <button
        type="button"
        onClick={() => handleLocationChange("all")}
        className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
          activeSlug === "all"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        All Locations
      </button>
      {locations.map((loc) => (
        <button
          key={loc.id}
          type="button"
          onClick={() => handleLocationChange(loc.slug)}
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
