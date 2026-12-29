import "server-only";

import sharp from "sharp";
import type {
  StorageExtension,
  SupportedImageMime,
  ValidatedImage,
} from "@/lib/storage/types";
import { MAX_IMAGE_BYTES } from "@/lib/storage/types";

/** Límite por archivo en servidor (el body de la Server Action deja margen). */
export { MAX_IMAGE_BYTES };
export const MAX_IMAGE_DIMENSION = 6000;
export const MAX_IMAGE_PIXELS = 36_000_000;

const MIME_EXTENSIONS: Record<SupportedImageMime, StorageExtension> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export type ImageValidationError =
  | "INVALID_FILE"
  | "INVALID_TYPE"
  | "INVALID_SIZE"
  | "INVALID_DIMENSIONS"
  | "INVALID_IMAGE";

export type ImageValidationResult =
  | { ok: true; image: ValidatedImage }
  | { ok: false; error: ImageValidationError };

function isSupportedMime(value: string): value is SupportedImageMime {
  return Object.hasOwn(MIME_EXTENSIONS, value);
}

function hasValidSignature(
  data: Uint8Array,
  mimeType: SupportedImageMime,
): boolean {
  const startsWith = (...bytes: number[]) =>
    bytes.every((byte, index) => data[index] === byte);

  switch (mimeType) {
    case "image/jpeg":
      return startsWith(0xff, 0xd8, 0xff);
    case "image/png":
      return startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/webp":
      return (
        startsWith(0x52, 0x49, 0x46, 0x46) &&
        data[8] === 0x57 &&
        data[9] === 0x45 &&
        data[10] === 0x42 &&
        data[11] === 0x50
      );
    case "image/avif": {
      const brand = new TextDecoder("ascii").decode(data.slice(8, 12));
      return (
        data[4] === 0x66 &&
        data[5] === 0x74 &&
        data[6] === 0x79 &&
        data[7] === 0x70 &&
        (brand === "avif" || brand === "avis")
      );
    }
  }
}

/**
 * Validación server-side de la imagen: MIME declarado, tamaño, firma real y
 * dimensiones decodificables por `sharp`. El buffer se procesa con límite de
 * píxeles para evitar bombas de descompresión.
 */
export async function validateImageFile(
  file: File,
): Promise<ImageValidationResult> {
  if (!(file instanceof File) || file.size <= 0) {
    return { ok: false, error: "INVALID_FILE" };
  }

  if (!isSupportedMime(file.type)) {
    return { ok: false, error: "INVALID_TYPE" };
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: "INVALID_SIZE" };
  }

  const data = new Uint8Array(await file.arrayBuffer());

  if (data.byteLength !== file.size || !hasValidSignature(data, file.type)) {
    return { ok: false, error: "INVALID_IMAGE" };
  }

  try {
    const metadata = await sharp(data, {
      limitInputPixels: MAX_IMAGE_PIXELS,
    }).metadata();
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;

    if (
      width <= 0 ||
      height <= 0 ||
      width > MAX_IMAGE_DIMENSION ||
      height > MAX_IMAGE_DIMENSION ||
      width * height > MAX_IMAGE_PIXELS
    ) {
      return { ok: false, error: "INVALID_DIMENSIONS" };
    }

    return {
      ok: true,
      image: {
        data,
        mimeType: file.type,
        extension: MIME_EXTENSIONS[file.type],
        size: data.byteLength,
        width,
        height,
      },
    };
  } catch {
    return { ok: false, error: "INVALID_IMAGE" };
  }
}
