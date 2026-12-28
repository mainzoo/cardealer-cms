"use client";

import { Link } from "@/i18n/navigation";
import { Heart } from "lucide-react";
import { routes } from "@/config/routes";
import { useEffect, useState } from "react";

interface FavouriteCounterProps {
  initialCount: number;
  initialIds: number[];
}

export function FavouriteCounter({
  initialCount,
  initialIds,
}: FavouriteCounterProps) {
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    const canonicalIds = [...new Set(initialIds)];
    sessionStorage.setItem("favourite-ids", JSON.stringify(canonicalIds));
    sessionStorage.setItem("favourite_ids", JSON.stringify(canonicalIds));

    const handleUpdate = (event: Event) => {
      const customEvent = event as CustomEvent<{ ids: number[] }>;
      setCount(customEvent.detail.ids.length);
    };

    window.addEventListener("favourites-updated", handleUpdate);

    return () => {
      window.removeEventListener("favourites-updated", handleUpdate);
    };
  }, [initialIds]);

  return (
    <Link
      href={routes.favourites}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-navbar-border bg-transparent text-navbar-foreground transition-colors hover:bg-navbar-hover"
    >
      <Heart
        className={
          count > 0
            ? "h-5 w-5 fill-brand-secondary-dark text-brand-secondary-dark"
            : "h-5 w-5 text-navbar-foreground"
        }
      />
      <span
        id="favourites-badge-count"
        className={`absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-brand-secondary text-[10px] font-bold text-brand-dark ring-2 ring-background ${count > 0 ? "flex" : "hidden"}`}
      >
        {count}
      </span>
    </Link>
  );
}
