/**
 * Contrato común de almacenamiento. Ninguna referencia expone credenciales ni
 * acopla el formulario al proveedor (local o R2).
 */

export type StorageDriverKind = "local" | "r2";
export type StorageArea = "temporary" | "final";
export type StorageExtension = "jpg" | "png" | "webp" | "avif";

/** Límite compartido cliente/servidor por archivo. */
export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

export type SupportedImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/avif";

export interface ValidatedImage {
  data: Uint8Array;
  mimeType: SupportedImageMime;
  extension: StorageExtension;
  size: number;
  width: number;
  height: number;
}

export interface StorageUploadInput {
  area: StorageArea;
  data: Uint8Array;
  mimeType: SupportedImageMime;
  extension: StorageExtension;
}

/** Extensión canónica por MIME permitido. */
export const IMAGE_MIME_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
} as const satisfies Record<SupportedImageMime, StorageExtension>;

export function isSupportedImageMime(
  value: string,
): value is SupportedImageMime {
  return Object.hasOwn(IMAGE_MIME_EXTENSIONS, value);
}

/** Límite del thumbhash serializado en base64 (32×32 ⇒ 36 caracteres). */
export const MAX_THUMBHASH_LENGTH = 64;

const THUMBHASH_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Validación pura del thumbhash recibido del cliente. Vive aquí (sin `sharp`)
 * para poder reutilizarse desde el esquema compartido cliente/servidor.
 */
export function isThumbHashString(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= MAX_THUMBHASH_LENGTH &&
    value.length % 4 === 0 &&
    THUMBHASH_REGEX.test(value)
  );
}

/** Expiración corta de una URL prefirmada de subida directa. */
export const PRESIGNED_UPLOAD_EXPIRES_SECONDS = 5 * 60;

export interface PresignedUploadRequest {
  mimeType: SupportedImageMime;
  size: number;
}

export interface PresignedUploadTicket {
  uploadUrl: string;
  tempKey: string;
  headers: { "Content-Type": SupportedImageMime };
  expiresIn: number;
}

export interface StoredObject {
  key: string;
  url: string;
  area: StorageArea;
}

export interface StorageDriver {
  readonly kind: StorageDriverKind;
  upload(input: StorageUploadInput): Promise<StoredObject>;
  /**
   * Genera una subida directa al almacenamiento si el driver lo soporta.
   * Devuelve `null` cuando debe usarse el flujo server-side (`upload`).
   */
  createPresignedUpload(
    input: PresignedUploadRequest,
  ): Promise<PresignedUploadTicket | null>;
  /** Mueve/copia una clave temporal al área final y devuelve la referencia. */
  promote(key: string): Promise<StoredObject>;
  /** Borrado best-effort de una clave ya validada. */
  delete(key: string): Promise<void>;
  /** Extrae la clave gestionada de una URL de entrega, si pertenece al driver. */
  keyFromUrl(url: string): string | null;
  /** Ruta local solo para el driver local (null en R2). */
  getFinalFilePath(key: string): string | null;
  isFinalKey(key: string): boolean;
}

const UUID_SOURCE =
  "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const EXTENSION_SOURCE = "(?:jpg|png|webp|avif)";

const STORAGE_KEY_REGEX = new RegExp(
  `^(tmp|classifieds)/${UUID_SOURCE}\\.${EXTENSION_SOURCE}$`,
);
const TEMP_KEY_REGEX = new RegExp(
  `^tmp/${UUID_SOURCE}\\.${EXTENSION_SOURCE}$`,
);
const FINAL_KEY_REGEX = new RegExp(
  `^classifieds/${UUID_SOURCE}\\.${EXTENSION_SOURCE}$`,
);
const LOCAL_MEDIA_URL_REGEX = new RegExp(
  `^/media/classifieds/${UUID_SOURCE}\\.${EXTENSION_SOURCE}$`,
);

export function isStorageKey(value: string): boolean {
  return STORAGE_KEY_REGEX.test(value);
}

export function isTemporaryStorageKey(value: string): boolean {
  return TEMP_KEY_REGEX.test(value);
}

export function isFinalStorageKey(value: string): boolean {
  return FINAL_KEY_REGEX.test(value);
}

export function isLocalMediaUrl(value: string): boolean {
  return LOCAL_MEDIA_URL_REGEX.test(value);
}

/**
 * Referencia persistida: URL local final o URL absoluta https existente
 * (R2/legado). Rechaza `//host`, `http://` y URLs con credenciales.
 */
export function isStoredImageReference(value: string): boolean {
  if (isLocalMediaUrl(value)) return true;
  if (!value.startsWith("https://")) return false;

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname.length > 0 &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

export function extensionFromKey(key: string): StorageExtension | null {
  const match = /\.(jpg|png|webp|avif)$/.exec(key);
  return match?.[1] !== undefined
    ? (match[1] as StorageExtension)
    : null;
}
