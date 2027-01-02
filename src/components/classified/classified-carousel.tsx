"use client";

import { useState, useMemo } from "react";
import { thumbHashToDataURL } from "thumbhash";
import { ChevronLeft, ChevronRight, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { ClassifiedImage as VehicleImage } from "@/components/shared/classified-image";
import { useTranslations } from "next-intl";

interface ClassifiedImage {
  id: number;
  src: string;
  alt: string | null;
  thumbhash: string | null;
  isMain: boolean;
}

interface ClassifiedCarouselProps {
  images: ClassifiedImage[];
  title: string | null;
}

const FALLBACK_BLUR_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const getBlurDataURL = (thumbhash?: string | null) => {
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

export function ClassifiedCarousel({ images, title }: ClassifiedCarouselProps) {
  const t = useTranslations("ClassifiedDetail");
  const [currentIndex, setCurrentIndex] = useState(0);

  const safeImages = images.length > 0 ? images : [{ id: 0, src: "", alt: title || t("vehicleImageAlt"), thumbhash: null, isMain: true }];
  const currentImage = safeImages[currentIndex] || safeImages[0];

  const blurDataURL = useMemo(
    () => getBlurDataURL(currentImage.thumbhash),
    [currentImage.thumbhash]
  );

  const handlePrevious = () => {
    setCurrentIndex((prev) => (prev === 0 ? safeImages.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev === safeImages.length - 1 ? 0 : prev + 1));
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Main Image */}
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-inventory-border bg-brand-light-muted dark:bg-brand-dark-soft shadow-sm">
        <VehicleImage
          placeholder="blur"
          blurDataURL={blurDataURL}
          src={currentImage.src}
          alt={currentImage.alt || title || t("vehicleImageAlt")}
          className="object-cover transition-all duration-300"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 60vw"
          quality={85}
        />

        {/* Counter Badge */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-md border border-white/15 bg-brand-dark/80 px-2.5 py-1 text-xs font-medium text-brand-light backdrop-blur-xs">
          <ImageIcon className="size-3.5" />
          <span>
            {currentIndex + 1} / {safeImages.length}
          </span>
        </div>

        {/* Navigation Arrows */}
        {safeImages.length > 1 && (
          <>
            <Button
              variant="secondary"
              size="icon"
              onClick={handlePrevious}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-brand-dark/70 text-brand-light backdrop-blur-md hover:bg-brand-primary hover:text-brand-dark hover:border-brand-primary shadow-md"
              aria-label={t("previousImage")}
            >
              <ChevronLeft className="size-5" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={handleNext}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-brand-dark/70 text-brand-light backdrop-blur-md hover:bg-brand-primary hover:text-brand-dark hover:border-brand-primary shadow-md"
              aria-label={t("nextImage")}
            >
              <ChevronRight className="size-5" />
            </Button>
          </>
        )}
      </div>

      {/* Thumbnails Strip */}
      {safeImages.length > 1 && (
        <div className="grid max-h-[22rem] grid-cols-5 gap-2 overflow-y-auto pr-1 sm:grid-cols-8 lg:grid-cols-10">
          {safeImages.map((img, idx) => (
            <button
              key={img.id}
              onClick={() => setCurrentIndex(idx)}
              className={cn(
                "relative aspect-[16/10] w-full overflow-hidden rounded-lg border-2 bg-brand-light-muted dark:bg-brand-dark-soft transition-all",
                currentIndex === idx
                  ? "border-brand-primary ring-2 ring-brand-primary/40 dark:border-brand-primary"
                  : "border-inventory-border opacity-75 hover:opacity-100 hover:border-brand-secondary dark:hover:border-brand-secondary transition-all"
              )}
            >
              <VehicleImage
                src={img.src}
                alt={img.alt || t("thumbnailAlt", { number: idx + 1 })}
                className="object-cover"
                fill
                loading="lazy"
                sizes="(max-width: 640px) 20vw, (max-width: 1024px) 12.5vw, 10vw"
                quality={50}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
