import "server-only";

import { randomUUID } from "node:crypto";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  IMAGE_MIME_EXTENSIONS,
  MAX_IMAGE_BYTES,
  PRESIGNED_UPLOAD_EXPIRES_SECONDS,
  isFinalStorageKey,
  isStorageKey,
  isSupportedImageMime,
  isTemporaryStorageKey,
  type PresignedUploadRequest,
  type PresignedUploadTicket,
  type StoredObject,
  type StorageDriver,
  type StorageUploadInput,
} from "@/lib/storage/types";
import {
  captureUnexpectedError,
  reportAbsorbedFailure,
} from "@/lib/observability";

interface R2Config {
  client: S3Client;
  bucket: string;
  publicBaseUrl: string;
}

function readRequired(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`[storage:r2] Missing required environment variable ${name}`);
  }

  return value;
}

function readConfig(): R2Config {
  const accessKeyId = readRequired("R2_ACCESS_KEY_ID");
  const secretAccessKey = readRequired("R2_SECRET_ACCESS_KEY");
  const bucket = readRequired("R2_BUCKET");
  const publicBaseUrl = readRequired("R2_PUBLIC_BASE_URL").replace(/\/+$/, "");
  const explicitEndpoint = process.env.R2_ENDPOINT?.trim();
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const endpoint =
    explicitEndpoint && explicitEndpoint !== ""
      ? explicitEndpoint
      : accountId && accountId !== ""
        ? `https://${accountId}.r2.cloudflarestorage.com`
        : null;

  if (endpoint === null) {
    throw new Error(
      "[storage:r2] Missing configuration: set R2_ENDPOINT or R2_ACCOUNT_ID",
    );
  }

  try {
    new URL(publicBaseUrl);
  } catch {
    throw new Error("[storage:r2] R2_PUBLIC_BASE_URL must be an absolute URL");
  }

  return {
    client: new S3Client({
      region: "auto",
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    }),
    bucket,
    publicBaseUrl,
  };
}

function publicUrl(publicBaseUrl: string, key: string): string {
  return `${publicBaseUrl}/${key}`;
}

function copySource(bucket: string, key: string): string {
  return `${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

export class R2StorageDriver implements StorageDriver {
  readonly kind = "r2" as const;
  private readonly config: R2Config;

  constructor() {
    this.config = readConfig();
  }

  async upload(input: StorageUploadInput): Promise<StoredObject> {
    const prefix = input.area === "temporary" ? "tmp" : "classifieds";
    const key = `${prefix}/${randomUUID()}.${input.extension}`;

    await this.config.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: input.data,
        ContentType: input.mimeType,
        CacheControl:
          input.area === "temporary"
            ? "no-store"
            : "public, max-age=31536000, immutable",
      }),
    );

    return {
      key,
      url: publicUrl(this.config.publicBaseUrl, key),
      area: input.area,
    };
  }

  async createPresignedUpload(
    input: PresignedUploadRequest,
  ): Promise<PresignedUploadTicket> {
    if (
      !isSupportedImageMime(input.mimeType) ||
      !Number.isInteger(input.size) ||
      input.size <= 0 ||
      input.size > MAX_IMAGE_BYTES
    ) {
      throw new Error("[storage:r2] Invalid presigned upload request");
    }

    const extension = IMAGE_MIME_EXTENSIONS[input.mimeType];
    const key = `tmp/${randomUUID()}.${extension}`;
    const command = new PutObjectCommand({
      Bucket: this.config.bucket,
      Key: key,
      ContentType: input.mimeType,
      ContentLength: input.size,
      CacheControl: "no-store",
    });

    const uploadUrl = await getSignedUrl(this.config.client, command, {
      expiresIn: PRESIGNED_UPLOAD_EXPIRES_SECONDS,
      // El PUT debe coincidir exactamente en tipo y tamaño declarados.
      signableHeaders: new Set(["content-type", "content-length"]),
    });

    return {
      uploadUrl,
      tempKey: key,
      headers: { "Content-Type": input.mimeType },
      expiresIn: PRESIGNED_UPLOAD_EXPIRES_SECONDS,
    };
  }

  async promote(key: string): Promise<StoredObject> {
    if (!isTemporaryStorageKey(key)) {
      throw new Error("[storage:r2] Only temporary keys can be promoted");
    }

    const extension = key.slice(key.lastIndexOf(".") + 1);
    const finalKey = `classifieds/${randomUUID()}.${extension}`;

    await this.config.client.send(
      new CopyObjectCommand({
        Bucket: this.config.bucket,
        Key: finalKey,
        CopySource: copySource(this.config.bucket, key),
        MetadataDirective: "REPLACE",
        ContentType: CONTENT_TYPES[extension] ?? "application/octet-stream",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    // La limpieza del temporal es best-effort: la copia final ya existe.
    try {
      await this.config.client.send(
        new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }),
      );
    } catch {
      // La limpieza del temporal no debe exponer detalles del objeto, pero
      // tampoco desaparecer en silencio: se reporta como fallo absorbido.
      const correlationId = reportAbsorbedFailure(
        "R2 temporary object cleanup failed after promotion",
        {
          operation: "storage.r2.cleanup-temporary-after-promote",
          tags: { driver: "r2", stage: "promote-cleanup" },
        },
      );

      console.warn("[storage] r2 temporary delete failed", correlationId);
    }

    return {
      key: finalKey,
      url: publicUrl(this.config.publicBaseUrl, finalKey),
      area: "final",
    };
  }

  async delete(key: string): Promise<void> {
    if (!isStorageKey(key)) return;

    try {
      await this.config.client.send(
        new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }),
      );
    } catch (error) {
      // Sin claves, bucket, endpoint ni detalles del error en logs.
      const correlationId = captureUnexpectedError(error, {
        operation: "storage.r2.delete",
        tags: { driver: "r2", stage: "delete" },
      });

      console.error("[storage] r2 delete failed", correlationId);
      throw error;
    }
  }

  keyFromUrl(url: string): string | null {
    const prefix = `${this.config.publicBaseUrl}/`;

    if (!url.startsWith(prefix)) return null;

    const key = url.slice(prefix.length);
    return isFinalStorageKey(key) ? key : null;
  }

  getFinalFilePath(): string | null {
    return null;
  }

  isFinalKey(key: string): boolean {
    return isFinalStorageKey(key);
  }
}
