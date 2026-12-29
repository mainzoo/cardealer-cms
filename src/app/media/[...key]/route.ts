import { readFile } from "node:fs/promises";
import { getStorageDriver } from "@/lib/storage";
import {
  isFinalStorageKey,
  type StorageExtension,
} from "@/lib/storage/types";

const CONTENT_TYPES: Record<StorageExtension, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

function contentTypeForKey(key: string): string {
  const extension = key.slice(key.lastIndexOf(".") + 1) as StorageExtension;

  return CONTENT_TYPES[extension] ?? "application/octet-stream";
}

/**
 * Entrega únicamente objetos finales gestionados por el driver local.
 * Las claves se validan contra el patrón estricto (sin path traversal) y las
 * subidas temporales responden 404.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key: segments } = await params;
  const key = segments.join("/");

  if (!isFinalStorageKey(key)) {
    return new Response(null, { status: 404 });
  }

  const driver = getStorageDriver();
  const filePath = driver.getFinalFilePath(key);

  if (filePath === null) {
    return new Response(null, { status: 404 });
  }

  try {
    const data = await readFile(filePath);

    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": contentTypeForKey(key),
        "Content-Length": String(data.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
