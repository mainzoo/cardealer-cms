import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  isFinalStorageKey,
  isStorageKey,
  isTemporaryStorageKey,
  type StoredObject,
  type StorageDriver,
  type StorageUploadInput,
} from "@/lib/storage/types";

const BASE_DIR = path.join(process.cwd(), "tmp", "media");

function resolveSafePath(key: string): string {
  const resolved = path.resolve(BASE_DIR, key);
  const prefix = `${BASE_DIR}${path.sep}`;

  if (!resolved.startsWith(prefix)) {
    throw new Error("[storage:local] Invalid storage key path");
  }

  return resolved;
}

function publicUrl(key: string): string {
  return `/media/${key}`;
}

export class LocalStorageDriver implements StorageDriver {
  readonly kind = "local" as const;

  async upload(input: StorageUploadInput): Promise<StoredObject> {
    const prefix = input.area === "temporary" ? "tmp" : "classifieds";
    const key = `${prefix}/${randomUUID()}.${input.extension}`;
    const filePath = resolveSafePath(key);

    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, input.data, { flag: "wx" });

    return { key, url: publicUrl(key), area: input.area };
  }

  async createPresignedUpload(): Promise<null> {
    // El driver local usa la Server Action existente para recibir el archivo.
    return null;
  }

  async promote(key: string): Promise<StoredObject> {
    if (!isTemporaryStorageKey(key)) {
      throw new Error("[storage:local] Only temporary keys can be promoted");
    }

    const extension = key.slice(key.lastIndexOf(".") + 1);
    const finalKey = `classifieds/${randomUUID()}.${extension}`;
    const sourcePath = resolveSafePath(key);
    const targetPath = resolveSafePath(finalKey);

    await mkdir(path.dirname(targetPath), { recursive: true });
    await rename(sourcePath, targetPath);

    return { key: finalKey, url: publicUrl(finalKey), area: "final" };
  }

  async delete(key: string): Promise<void> {
    if (!isStorageKey(key)) return;

    await rm(resolveSafePath(key), { force: true });
  }

  keyFromUrl(url: string): string | null {
    if (!url.startsWith("/media/")) return null;

    const key = url.slice("/media/".length);
    return isFinalStorageKey(key) ? key : null;
  }

  getFinalFilePath(key: string): string | null {
    return isFinalStorageKey(key) ? resolveSafePath(key) : null;
  }

  isFinalKey(key: string): boolean {
    return isFinalStorageKey(key);
  }
}
