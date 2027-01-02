"use client";

import { useState } from "react";
import Image, { type ImageProps } from "next/image";

const PLACEHOLDER_SRC = "/images/car-placeholder.svg";

type ClassifiedImageProps = Omit<ImageProps, "src"> & {
  src?: string | null;
};

function ImageWithFallback({ src, alt, onError, ...props }: ClassifiedImageProps) {
  const [hasError, setHasError] = useState(false);
  const imageSrc = hasError ? PLACEHOLDER_SRC : src || PLACEHOLDER_SRC;
  const showingPlaceholder = imageSrc === PLACEHOLDER_SRC;

  return (
    <Image
      {...props}
      src={imageSrc}
      alt={alt}
      unoptimized={showingPlaceholder || props.unoptimized === true}
      onError={(event) => {
        if (!showingPlaceholder) setHasError(true);
        onError?.(event);
      }}
    />
  );
}

export function ClassifiedImage({ src, ...props }: ClassifiedImageProps) {
  const normalizedSrc = src?.trim() || PLACEHOLDER_SRC;

  return (
    <ImageWithFallback
      key={normalizedSrc}
      {...props}
      src={normalizedSrc}
    />
  );
}
