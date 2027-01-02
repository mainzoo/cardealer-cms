import "server-only";

import sharp from "sharp";
import { rgbaToThumbHash } from "thumbhash";
import {
  MAX_IMAGE_BYTES,
  isThumbHashString,
} from "@/lib/storage/types";

/**
 * Generación de thumbhash para imágenes verificadas en servidor.
 *
 * El pipeline siempre reduce primero (resize a como máximo 32 px) y solo
 * después extrae RGBA con `ensureAlpha().raw()`. Pasar los bytes originales a
 * `rgbaToThumbHash` consumiría memoria proporcional al tamaño real de la
 * imagen, así que la reducción es obligatoria.
 *
 * Ante error, timeout o exceso de píxeles se devuelve de inmediato el hash gris
 * de 1×1 (mismo valor que usa el seed), de modo que la UI conserva su
 * placeholder difuminado sin bloquear la subida.
 */

/** Lado máximo del thumbnail antes de extraer RGBA. */
const THUMBHASH_MAX_SIZE = 32;

/** Presupuesto de tiempo: nunca bloquea la subida por una miniatura. */
const THUMBHASH_TIMEOUT_MS = 2_000;

/** Límite de píxeles de entrada (mismo techo que la validación de imagen). */
const THUMBHASH_MAX_INPUT_PIXELS = 36_000_000;

let cachedFallback: string | null = null;

/** Hash gris de 1×1 usado cuando no se puede calcular uno real. */
export function getFallbackThumbHash(): string {
  if (cachedFallback === null) {
    cachedFallback = Buffer.from(
      rgbaToThumbHash(1, 1, new Uint8Array([128, 128, 128, 255])),
    ).toString("base64");
  }

  return cachedFallback;
}

/**
 * Carrera con timeout que resuelve `null` tanto si la promesa falla como si
 * excede el presupuesto. El rechazo se consume aquí para no quedar como
 * `unhandledRejection` aunque el trabajo siga en segundo plano.
 */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

async function extractThumbHash(data: Uint8Array): Promise<string> {
  // Reducción previa: RGBA se extrae solo del thumbnail, nunca del original.
  const { data: rgba, info } = await sharp(data, {
    limitInputPixels: THUMBHASH_MAX_INPUT_PIXELS,
  })
    .resize({
      width: THUMBHASH_MAX_SIZE,
      height: THUMBHASH_MAX_SIZE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width ?? 0;
  const height = info.height ?? 0;

  if (
    width <= 0 ||
    height <= 0 ||
    rgba.byteLength !== width * height * 4
  ) {
    throw new Error("[thumbhash] unexpected raw buffer geometry");
  }

  return Buffer.from(rgbaToThumbHash(width, height, rgba)).toString("base64");
}

/**
 * Calcula el thumbhash de bytes ya validados. Siempre devuelve un valor
 * utilizable (real o gris) y nunca lanza.
 */
export async function createThumbHashFromBytes(
  data: Uint8Array,
): Promise<string> {
  if (data.byteLength === 0 || data.byteLength > MAX_IMAGE_BYTES) {
    return getFallbackThumbHash();
  }

  try {
    const encoded = await withTimeout(
      extractThumbHash(data),
      THUMBHASH_TIMEOUT_MS,
    );

    if (encoded !== null && isThumbHashString(encoded)) {
      return encoded;
    }
  } catch {
    // Sin detalles de la imagen en logs: solo un aviso agregado.
    console.warn("[thumbhash] generation failed, using gray fallback");
  }

  return getFallbackThumbHash();
}

/**
 * Variante para vías con bytes verificados: devuelve `null` cuando solo se
 * pudo obtener el hash gris, de forma que la propiedad `thumbhash` se omita
 * del payload y el servidor aplique su propio fallback.
 */
export async function tryCreateThumbHashFromBytes(
  data: Uint8Array,
): Promise<string | null> {
  const fallback = getFallbackThumbHash();

  if (data.byteLength === 0 || data.byteLength > MAX_IMAGE_BYTES) {
    return null;
  }

  try {
    const encoded = await withTimeout(
      extractThumbHash(data),
      THUMBHASH_TIMEOUT_MS,
    );

    if (encoded === null || encoded === fallback || !isThumbHashString(encoded)) {
      return null;
    }

    return encoded;
  } catch {
    console.warn("[thumbhash] generation failed, using gray fallback");
    return null;
  }
}
