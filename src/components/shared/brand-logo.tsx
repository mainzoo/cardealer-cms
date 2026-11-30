"use client";

import { createElement, useState } from "react";
import { cn } from "@/lib/utils";
import {
  getMakeInitials,
  getMakeLogoIcon,
  getCarLogoDatasetUrl,
  getValidMakeImageSrc,
} from "@/lib/make-logos";

interface BrandLogoProps {
  name: string;
  image?: string | null;
  className?: string;
}

function MakeLogoFallback({ name }: { name: string }) {
  const LogoIcon = getMakeLogoIcon(name);

  if (LogoIcon) {
    return createElement(LogoIcon, {
      "aria-hidden": true,
      className: "h-10 w-10 max-w-full text-primary",
      color: "currentColor",
      size: 40,
      title: name,
    });
  }

  return (
    <span
      role="img"
      aria-label={`${name} logo`}
      className="inline-flex items-center justify-center rounded-lg border border-primary/20 bg-primary/10 px-3 py-2 font-bold tracking-wider text-primary dark:bg-primary/15"
    >
      {getMakeInitials(name)}
    </span>
  );
}

function ExternalMakeImage({
  customSrc,
  datasetSrc,
  name,
}: {
  customSrc: string | null;
  datasetSrc: string;
  name: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  let src: string | null = null;
  if (customSrc && failedSrc !== customSrc) {
    src = customSrc;
  } else if (failedSrc !== datasetSrc) {
    src = datasetSrc;
  }

  if (!src) return <MakeLogoFallback name={name} />;

  return (
    // eslint-disable-next-line @next/next/no-img-element -- CMS image hosts are not known to next/image.
    <img
      src={src}
      alt={name}
      loading="lazy"
      decoding="async"
      className="h-full w-full object-contain"
      onError={() => setFailedSrc(src)}
    />
  );
}

export function BrandLogo({ name, image, className }: BrandLogoProps) {
  const customSrc = getValidMakeImageSrc(image);
  const datasetSrc = getCarLogoDatasetUrl(name);

  return (
    <span
      className={cn("flex h-full w-full items-center justify-center", className)}
    >
      <ExternalMakeImage
        key={`${customSrc ?? ""}:${datasetSrc}`}
        customSrc={customSrc}
        datasetSrc={datasetSrc}
        name={name}
      />
    </span>
  );
}
