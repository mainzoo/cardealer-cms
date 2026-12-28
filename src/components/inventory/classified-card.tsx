"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { thumbHashToDataURL } from "thumbhash";
import { HTMLParser } from "../shared/html-parser";
import { GaugeCircle, Cog, Fuel, Paintbrush } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FavouriteButton } from "./favourite-button";
import { ClassifiedImage } from "@/components/shared/classified-image";
import { routes } from "@/config/routes";
import type { ClassifiedWithImages, Favourites } from "@/config/types";
import { useTranslations } from "next-intl";
import {
    translateVehicleValue,
    type VehicleValueLabelKey,
} from "@/lib/vehicle-value-label";

interface ClassifiedCardProps {
    classified: ClassifiedWithImages;
    favourites: Favourites | null;
}

const FALLBACK_BLUR_DATA_URL =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const getBlurDataURL = (thumbhash?: string) => {
    if (!thumbhash) return FALLBACK_BLUR_DATA_URL;

    try {
        const binary = atob(thumbhash);
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
        const dataURL = thumbHashToDataURL(bytes);
        return dataURL.startsWith("data:image/") ? dataURL : FALLBACK_BLUR_DATA_URL;
    } catch {
        return FALLBACK_BLUR_DATA_URL;
    }
};

const getKeyClassifiedInfo = (
    classified: ClassifiedWithImages,
    translate: (key: VehicleValueLabelKey) => string,
) => {
    return [
        {
            id: "odoReading",
            icon: <GaugeCircle className="w-4 h-4 shrink-0 text-brand-primary-dark dark:text-brand-primary" />,
            value: `${classified.odoReading.toLocaleString()} ${translateVehicleValue(classified.odoUnit, translate)}`,
        },
        {
            id: "transmission",
            icon: <Cog className="w-4 h-4 shrink-0 text-brand-primary-dark dark:text-brand-primary" />,
            value: translateVehicleValue(classified.transmission, translate),
        },
        {
            id: "fuelType",
            icon: <Fuel className="w-4 h-4 shrink-0 text-brand-primary-dark dark:text-brand-primary" />,
            value: translateVehicleValue(classified.fuelType, translate),
        },
        {
            id: "color",
            icon: <Paintbrush className="w-4 h-4 shrink-0 text-brand-primary-dark dark:text-brand-primary" />,
            value: translateVehicleValue(classified.color, translate),
        },
    ];
};

export const ClassifiedCard = (props: ClassifiedCardProps) => {
    const { classified, favourites } = props;
    const t = useTranslations("ClassifiedCard");
    const tValues = useTranslations("VehicleValues");
    const [isFav, setIsFav] = useState(favourites?.ids.includes(classified.id) ?? false);
    const pathname = usePathname();

    const syncFromStorage = useCallback(() => {
        const stored = sessionStorage.getItem("favourite-ids");
        if (stored) {
            const ids: number[] = JSON.parse(stored);
            setIsFav(ids.includes(classified.id));
        }
    }, [classified.id]);

    useEffect(() => {
        const handleUpdate = (event: Event) => {
            const customEvent = event as CustomEvent<{ ids: number[] }>;
            setIsFav(customEvent.detail.ids.includes(classified.id));
        };

        window.addEventListener("favourites-updated", handleUpdate);
        window.addEventListener("pageshow", syncFromStorage);
        window.addEventListener("focus", syncFromStorage);
        
        return () => {
            window.removeEventListener("favourites-updated", handleUpdate);
            window.removeEventListener("pageshow", syncFromStorage);
            window.removeEventListener("focus", syncFromStorage);
        };
    }, [classified.id, syncFromStorage]);

    const isVisible = pathname !== routes.favourites || isFav;
    const mainImage = classified.images.find(img => img.isMain) || classified.images[0];
    const blurDataURL = useMemo(
        () => getBlurDataURL(mainImage?.thumbhash),
        [mainImage?.thumbhash],
    );

    return (
        <AnimatePresence>
            {isVisible && (
                <motion.div
                    initial={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    className="group relative overflow-hidden rounded-xl border border-inventory-border bg-inventory text-inventory-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-secondary hover:shadow-lg hover:shadow-brand-secondary/10 dark:hover:border-brand-primary dark:hover:shadow-brand-primary/10 flex flex-col justify-between min-w-0"
                >
                    <div className="relative min-w-0">
                        <FavouriteButton classifiedId={classified.id} isFavourite={isFav} />
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-brand-light-muted dark:bg-brand-dark-soft">
                            <ClassifiedImage
                                placeholder="blur"
                                blurDataURL={blurDataURL}
                                src={mainImage?.src}
                                alt={mainImage?.alt || classified.title || t("vehicleImageAlt")}
                                className="object-cover transition-transform duration-300 group-hover:scale-105"
                                fill={true}
                                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                                quality={80}
                            />
                        </div>
                        <div className="p-4 flex flex-col gap-2">
                            <div className="flex items-center justify-between">
                                <span className="inline-flex items-center rounded-md border border-white/15 bg-brand-dark/80 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-brand-light backdrop-blur-xs">
                                    {classified.year}
                                </span>
                                <span className="inline-flex items-center rounded-lg bg-brand-primary px-2.5 py-1 text-base font-bold text-brand-dark shadow-xs">
                                    ${classified.price.toLocaleString()}
                                </span>
                            </div>
                            <Link href={routes.singleClassified(classified.slug)} prefetch={false}>
                                <h3 className="font-semibold tracking-tight line-clamp-1 hover:underline">
                                    {classified.title || `${classified.year} ${t("vehicle")}`}
                                </h3>
                            </Link>

                            {classified.description && (
                                <div className="text-xs text-muted-foreground line-clamp-2 mt-1">
                                    <HTMLParser html={classified.description} />
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="p-4 pt-0 border-t border-inventory-border mt-2 flex flex-col gap-3">
                        <ul className="grid grid-cols-2 gap-2 text-xs text-muted-foreground pt-3">
                            {getKeyClassifiedInfo(classified, tValues)
                                .filter((v) => Boolean(v.value))
                                .map(({ id, icon, value }) => (
                                    <li key={id} className="flex items-center gap-1.5 capitalize">
                                        {icon}
                                        <span className="truncate">{value}</span>
                                    </li>
                                ))}
                        </ul>

                        <div className="mt-2 flex flex-col lg:flex-row space-y-2 lg:space-y-0 lg:gap-x-2 w-full">
                            <Button
                                variant="outline"
                                size="sm"
                                className="flex-1 border-inventory-border dark:border-inventory-border dark:bg-transparent transition-colors hover:border-brand-primary hover:bg-brand-primary hover:text-brand-dark dark:hover:border-brand-primary dark:hover:bg-brand-primary dark:hover:text-brand-dark py-2 lg:py-2.5 h-full text-xs md:text-sm xl:text-base"
                                render={<Link href={routes.singleClassified(classified.slug)} prefetch={false} />}
                            >
                                {t("viewDetails")}
                            </Button>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
