"use client";

import { useSyncExternalStore, useMemo, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { endpoints } from "@/config/endpoints";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

interface FavouriteButtonProps {
    classifiedId: number;
    isFavourite: boolean;
    className?: string;
}

const subscribe = (cb: () => void) => {
    window.addEventListener("favourites-updated", cb);
    window.addEventListener("storage", cb);
    window.addEventListener("pageshow", cb);
    window.addEventListener("focus", cb);
    return () => {
        window.removeEventListener("favourites-updated", cb);
        window.removeEventListener("storage", cb);
        window.removeEventListener("pageshow", cb);
        window.removeEventListener("focus", cb);
    };
};

const getSnapshot = () => {
    if (typeof window === "undefined") return "";
    return sessionStorage.getItem("favourite-ids") || sessionStorage.getItem("favourite_ids") || "";
};

const getServerSnapshot = () => "";

export const FavouriteButton = ({
    classifiedId,
    isFavourite: initialIsFavourite,
    className,
}: FavouriteButtonProps) => {
    const [isLoading, setIsLoading] = useState(false);
    const t = useTranslations("Favourites");
    const router = useRouter();
    const storeSnapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

    useEffect(() => {
        if (typeof window !== "undefined") {
            const existing = sessionStorage.getItem("favourite-ids") || sessionStorage.getItem("favourite_ids");
            if (!existing && initialIsFavourite) {
                const initialIds = [classifiedId];
                sessionStorage.setItem("favourite-ids", JSON.stringify(initialIds));
                sessionStorage.setItem("favourite_ids", JSON.stringify(initialIds));
                window.dispatchEvent(new CustomEvent("favourites-updated", { detail: { ids: initialIds } }));
            }
        }
    }, [initialIsFavourite, classifiedId]);

    const isFav = useMemo(() => {
        if (!storeSnapshot) return initialIsFavourite;
        try {
            return (JSON.parse(storeSnapshot) as number[]).includes(classifiedId);
        } catch {
            return initialIsFavourite;
        }
    }, [storeSnapshot, initialIsFavourite, classifiedId]);

    const handleClick = async () => {
        setIsLoading(true);
        const nextFav = !isFav;
        const stored = sessionStorage.getItem("favourite-ids") || sessionStorage.getItem("favourite_ids");
        const previousIds: number[] = stored ? JSON.parse(stored) : [];
        let currentIds = [...previousIds];
        if (nextFav) {
            if (!currentIds.includes(classifiedId)) currentIds.push(classifiedId);
        } else {
            currentIds = currentIds.filter((id) => id !== classifiedId);
        }
        sessionStorage.setItem("favourite-ids", JSON.stringify(currentIds));
        sessionStorage.setItem("favourite_ids", JSON.stringify(currentIds));
        window.dispatchEvent(new CustomEvent("favourites-updated", { detail: { ids: currentIds } }));

        try {
            const res = await fetch(endpoints.favourites, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: classifiedId }),
            });
            if (!res.ok) {
                const responseBody = await res.json() as { ids?: unknown };
                const rollback = Array.isArray(responseBody.ids)
                    ? responseBody.ids.filter((id): id is number => Number.isSafeInteger(id))
                    : previousIds;
                sessionStorage.setItem("favourite-ids", JSON.stringify(rollback));
                sessionStorage.setItem("favourite_ids", JSON.stringify(rollback));
                window.dispatchEvent(new CustomEvent("favourites-updated", { detail: { ids: rollback } }));
                toast.error(t("updateFailed"));
            } else {
                const data = await res.json();
                sessionStorage.setItem("favourite-ids", JSON.stringify(data.ids));
                sessionStorage.setItem("favourite_ids", JSON.stringify(data.ids));
                window.dispatchEvent(new CustomEvent("favourites-updated", { detail: { ids: data.ids } }));
                router.refresh();
            }
        } catch {
            sessionStorage.setItem("favourite-ids", JSON.stringify(previousIds));
            sessionStorage.setItem("favourite_ids", JSON.stringify(previousIds));
            window.dispatchEvent(new CustomEvent("favourites-updated", { detail: { ids: previousIds } }));
            toast.error(t("updateFailed"));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleClick}
            disabled={isLoading}
            aria-label={isFav ? t("removeFromFavorites") : t("addToFavorites")}
            className={cn(
                "group absolute top-3 right-3 z-10 rounded-full bg-black/40 hover:bg-black/60 dark:hover:bg-black/60 text-white backdrop-blur-xs transition-all duration-200 h-8 w-8 lg:h-9 lg:w-9 p-0 hover:border-brand-secondary/50",
                isFav && "bg-black/60 text-brand-secondary",
                className
            )}
        >
            <Heart
                className={cn(
                    "w-4 h-4 lg:w-5 lg:h-5 transition-all duration-200",
                    isFav
                        ? "fill-brand-secondary text-brand-secondary scale-110"
                        : "text-white group-hover:text-brand-secondary-light"
                )}
            />
        </Button>
    );
};



