"use server";

import { getAuthorization } from "@/lib/auth/authorization";
import {
  deleteTemporaryStorageKey,
  getStorageDriver,
} from "@/lib/storage";
import { isTemporaryStorageKey } from "@/lib/storage/types";
import { validateImageFile } from "@/lib/storage/validate-image";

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
}

function fail(message: ClassifiedImageMessageCode): ClassifiedImageActionState {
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
    };
  } catch (error) {
    console.error("[storage] uploadClassifiedImageAction failed", error);
    return fail("ERROR");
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
    console.error("[storage] discardClassifiedImageAction failed", error);
    return fail("ERROR");
  }
}
