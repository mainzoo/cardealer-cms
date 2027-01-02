"use server";

import { getAuthorization } from "@/lib/auth/authorization";
import {
  createPresignedImageUpload,
  deleteTemporaryStorageKey,
  getStorageDriver,
} from "@/lib/storage";
import {
  MAX_IMAGE_BYTES,
  isSupportedImageMime,
  isTemporaryStorageKey,
  type SupportedImageMime,
} from "@/lib/storage/types";
import { tryCreateThumbHashFromBytes } from "@/lib/storage/thumbhash";
import { validateImageFile } from "@/lib/storage/validate-image";
import { captureUnexpectedError } from "@/lib/observability";

export type ClassifiedImageMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_FILE"
  | "INVALID_TYPE"
  | "INVALID_SIZE"
  | "INVALID_DIMENSIONS"
  | "INVALID_IMAGE"
  | "ERROR";

export interface ClassifiedImageActionState {
  success: boolean;
  message: ClassifiedImageMessageCode;
  /** Clave temporal opaca para enviar al guardar el anuncio. */
  key?: string;
  width?: number;
  height?: number;
  mimeType?: string;
  size?: number;
  /**
   * Miniatura difuminada calculada sobre los bytes verificados. Se omite si
   * solo se obtuvo el hash gris de respaldo.
   */
  thumbhash?: string;
}

export type ClassifiedImageUploadTarget =
  | { success: true; message: "SUCCESS"; mode: "local" }
  | {
      success: true;
      message: "SUCCESS";
      mode: "presigned";
      uploadUrl: string;
      tempKey: string;
      headers: { "Content-Type": SupportedImageMime };
      expiresIn: number;
    }
  | {
      success: false;
      message: Exclude<ClassifiedImageMessageCode, "SUCCESS">;
    };

function fail(message: ClassifiedImageMessageCode): ClassifiedImageActionState {
  return { success: false, message };
}

function failUploadPreparation(
  message: Exclude<ClassifiedImageMessageCode, "SUCCESS">,
): ClassifiedImageUploadTarget {
  return { success: false, message };
}

async function readAuthorizationFailure(): Promise<
  "UNAUTHORIZED" | "FORBIDDEN" | null
> {
  const authorization = await getAuthorization();

  if (authorization.status === "AUTHENTICATED") {
    return null;
  }

  return authorization.status === "FORBIDDEN" ? "FORBIDDEN" : "UNAUTHORIZED";
}

/**
 * Sube una imagen a un área temporal opaca. Solo administradores con 2FA
 * completado pueden invocarla; el archivo se valida antes de tocar el storage.
 * El thumbhash se deriva de los mismos bytes ya verificados, sin descargas
 * adicionales, y se omite del resultado si solo hubo fallback gris.
 */
export async function uploadClassifiedImageAction(
  formData: FormData,
): Promise<ClassifiedImageActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const file = formData.get("file");

  if (!(file instanceof File)) {
    return fail("INVALID_FILE");
  }

  const validation = await validateImageFile(file);
  if (!validation.ok) return fail(validation.error);

  const thumbhash = await tryCreateThumbHashFromBytes(validation.image.data);

  try {
    const stored = await getStorageDriver().upload({
      area: "temporary",
      data: validation.image.data,
      mimeType: validation.image.mimeType,
      extension: validation.image.extension,
    });

    return {
      success: true,
      message: "SUCCESS",
      key: stored.key,
      width: validation.image.width,
      height: validation.image.height,
      mimeType: validation.image.mimeType,
      size: validation.image.size,
      ...(thumbhash === null ? {} : { thumbhash }),
    };
  } catch (error) {
    const correlationId = captureUnexpectedError(error, {
      operation: "storage.upload-classified-image",
      tags: { stage: "upload" },
    });

    console.error("[storage] image upload failed", correlationId);
    return fail("ERROR");
  }
}

/**
 * Prepara una subida directa a R2. En modo local devuelve `mode: "local"`
 * para que el cliente conserve la Server Action de subida existente.
 */
export async function prepareClassifiedImageUploadAction(
  formData: FormData,
): Promise<ClassifiedImageUploadTarget> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return failUploadPreparation(denied);

  const mimeType = formData.get("mimeType");
  const rawSize = formData.get("size");
  const size =
    typeof rawSize === "string" && rawSize.trim() !== ""
      ? Number(rawSize)
      : Number.NaN;

  if (typeof mimeType !== "string" || !isSupportedImageMime(mimeType)) {
    return failUploadPreparation("INVALID_TYPE");
  }

  if (!Number.isInteger(size) || size <= 0 || size > MAX_IMAGE_BYTES) {
    return failUploadPreparation("INVALID_SIZE");
  }

  try {
    const ticket = await createPresignedImageUpload({ mimeType, size });

    if (ticket === null) {
      return { success: true, message: "SUCCESS", mode: "local" };
    }

    return {
      success: true,
      message: "SUCCESS",
      mode: "presigned",
      uploadUrl: ticket.uploadUrl,
      tempKey: ticket.tempKey,
      headers: ticket.headers,
      expiresIn: ticket.expiresIn,
    };
  } catch (error) {
    // Sin endpoint, bucket, claves ni detalles del SDK en logs.
    const correlationId = captureUnexpectedError(error, {
      operation: "storage.prepare-classified-image-upload",
      tags: { stage: "prepare-upload" },
    });

    console.error("[storage] presigned upload preparation failed", correlationId);
    return failUploadPreparation("ERROR");
  }
}

/** Limpieza best-effort de una subida temporal descartada por el formulario. */
export async function discardClassifiedImageAction(
  formData: FormData,
): Promise<ClassifiedImageActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const key = formData.get("key");

  if (typeof key !== "string" || !isTemporaryStorageKey(key)) {
    return fail("INVALID_FILE");
  }

  try {
    await deleteTemporaryStorageKey(key);
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    const correlationId = captureUnexpectedError(error, {
      operation: "storage.discard-classified-image",
      tags: { stage: "discard" },
    });

    console.error("[storage] temporary image discard failed", correlationId);
    return fail("ERROR");
  }
}
