import "server-only";

import { LocalStorageDriver } from "@/lib/storage/local-driver";
import { R2StorageDriver } from "@/lib/storage/r2-driver";
import {
  isTemporaryStorageKey,
  type PresignedUploadRequest,
  type PresignedUploadTicket,
  type StorageDriver,
} from "@/lib/storage/types";
import { captureUnexpectedError } from "@/lib/observability";

let cachedDriver: StorageDriver | null = null;

/**
 * Selecciona el driver según `MEDIA_STORAGE_DRIVER` (`local` por defecto).
 * R2 falla al construirse si falta cualquier variable obligatoria.
 */
export function getStorageDriver(): StorageDriver {
  if (cachedDriver !== null) return cachedDriver;

  const mode = (process.env.MEDIA_STORAGE_DRIVER?.trim() || "local").toLowerCase();

  if (mode === "local") {
    cachedDriver = new LocalStorageDriver();
    return cachedDriver;
  }

  if (mode === "r2") {
    cachedDriver = new R2StorageDriver();
    return cachedDriver;
  }

  throw new Error(
    `[storage] Unsupported MEDIA_STORAGE_DRIVER "${mode}". Use "local" or "r2".`,
  );
}

/**
 * Solicita una subida directa al driver activo. `null` significa que debe
 * usarse el flujo server-side existente (driver local).
 */
export async function createPresignedImageUpload(
  input: PresignedUploadRequest,
): Promise<PresignedUploadTicket | null> {
  return getStorageDriver().createPresignedUpload(input);
}

/**
 * Promueve una clave temporal a la referencia persistible. Las referencias ya
 * persistidas (URL final o legado https) se devuelven sin cambios.
 */
export async function promoteStoredImageReference(
  src: string,
): Promise<string> {
  if (!isTemporaryStorageKey(src)) return src;

  const stored = await getStorageDriver().promote(src);
  return stored.url;
}

/** Borra una imagen gestionada a partir de su URL; ignora URLs externas. */
export async function deleteStoredImageReference(src: string): Promise<void> {
  const driver = getStorageDriver();
  const key = driver.keyFromUrl(src);

  if (key === null) {
    // Sin exponer la URL original en logs.
    console.warn("[storage] delete skipped: unmanaged image reference");
    return;
  }

  try {
    await driver.delete(key);
  } catch (error) {
    // Sin claves ni URLs en logs; el error se reporta saneado y marcado para
    // que la limpieza que lo invoca no lo duplique.
    const correlationId = captureUnexpectedError(error, {
      operation: "storage.delete-image",
      tags: { driver: driver.kind, stage: "delete" },
    });

    console.error("[storage] delete failed", correlationId);
    throw error;
  }
}

/** Limpia una subida temporal que no llegó a guardarse. */
export async function deleteTemporaryStorageKey(key: string): Promise<void> {
  if (!isTemporaryStorageKey(key)) return;

  const driver = getStorageDriver();

  try {
    await driver.delete(key);
  } catch (error) {
    const correlationId = captureUnexpectedError(error, {
      operation: "storage.delete-temporary-image",
      tags: { driver: driver.kind, stage: "delete-temporary" },
    });

    console.error("[storage] temporary delete failed", correlationId);
    throw error;
  }
}
