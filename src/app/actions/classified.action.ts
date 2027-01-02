"use server";

import { revalidatePath } from "next/cache";
import { ClassifiedStatus, Prisma, ReservationStatus } from "@prisma/client";
import {
  batchDeleteStatusValues,
  classifiedIdSchema,
  createClassifiedSchema,
  deleteClassifiedsBatchSchema,
  updateClassifiedSchema,
  updateClassifiedStatusSchema,
  type ClassifiedValidationCode,
} from "@/app/schemas/classified.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import {
  deleteStoredImageReference,
  deleteTemporaryStorageKey,
  promoteStoredImageReference,
} from "@/lib/storage";
import { getFallbackThumbHash } from "@/lib/storage/thumbhash";
import { isTemporaryStorageKey } from "@/lib/storage/types";
import {
  captureUnexpectedError,
  createCorrelationId,
  reportSettledFailures,
} from "@/lib/observability";
import { prisma } from "@/lib/prisma";

import { getAuthorization } from "@/lib/auth/authorization";
import { decodeVin, type VinDecodedData } from "@/lib/vin-decoder";

type ClassifiedActionMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "SLUG_TAKEN"
  | "VIN_TAKEN"
  | "DUPLICATE"
  | "NOT_FOUND"
  | "SOLD_NOT_DELETABLE"
  | "SOLD_NOT_EDITABLE"
  | "HAS_RESERVATIONS"
  | "ACTIVE_RESERVATIONS"
  | "SOLD_LOCKED"
  | "CONFLICT"
  | "ERROR";

export interface ClassifiedActionState {
  success: boolean;
  message: ClassifiedActionMessageCode | "";
  /** Errores por campo: nombre del campo → código localizable. */
  errors?: Record<string, string>;
  /** Solo para borrado en lote: filas realmente eliminadas. */
  deletedCount?: number;
}

const FALLBACK_MESSAGE_CODES = [
  "SLUG_REQUIRED",
  "INVALID_SLUG",
  "INVALID_NUMBER",
  "INVALID_IMAGE_URL",
  "IMAGE_ALT_REQUIRED",
  "IMAGE_REQUIRED",
  "IMAGE_LIMIT",
  "INVALID_INPUT",
] as const satisfies readonly ClassifiedValidationCode[];

/**
 * Distingue sesión ausente/2FA pendiente (`UNAUTHORIZED`) de sesión verificada
 * sin rol administrativo (`FORBIDDEN`).
 */
async function readAuthorizationFailure(): Promise<
  "UNAUTHORIZED" | "FORBIDDEN" | null
> {
  const authorization = await getAuthorization();

  if (authorization.status === "AUTHENTICATED") {
    return null;
  }

  return authorization.status === "FORBIDDEN" ? "FORBIDDEN" : "UNAUTHORIZED";
}

function fail(
  message: ClassifiedActionMessageCode,
  errors?: Record<string, string>,
): ClassifiedActionState {
  return errors
    ? { success: false, message, errors }
    : { success: false, message };
}

function readText(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

function readNumber(value: FormDataEntryValue | null): number {
  if (typeof value !== "string" || value.trim() === "") {
    return Number.NaN;
  }

  return Number(value);
}

function readNullableNumber(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || value.trim() === "" || value === "none") {
    return null;
  }

  return Number(value);
}

function revalidateClassifiedPaths(slug?: string): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.classifieds, locale }));
    revalidatePath(getPathname({ href: routes.inventory, locale }));
    revalidatePath(getPathname({ href: routes.home, locale }));

    if (slug) {
      revalidatePath(
        getPathname({ href: routes.singleClassified(slug), locale }),
      );
    }
  }
}

/**
 * Vistas administrativas que dependen del estado de venta de un vehículo.
 * Se revalidan cuando un clasificado pasa a `SOLD` desde inventario.
 */
function revalidateSaleSurfaces(): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.reservations, locale }));
    revalidatePath(getPathname({ href: routes.admin.customers, locale }));
    revalidatePath(getPathname({ href: routes.admin.dashboard, locale }));
  }
}

/**
 * Invariantes de estado de venta de un vehículo:
 * - Entrar en `SOLD` exige que no queden reservas activas
 *   (`PENDING`/`CONFIRMED`).
 * - Salir de `SOLD` exige que no existan reservas `COMPLETED` que respalden la
 *   venta cerrada.
 *
 * Devuelve el código localizable del bloqueo o `null` si la transición es
 * válida. Se ejecuta dentro de la transacción de la mutación.
 */
async function readStatusTransitionBlock(
  tx: Prisma.TransactionClient,
  params: {
    id: number;
    previousStatus: ClassifiedStatus;
    nextStatus: ClassifiedStatus;
  },
): Promise<"ACTIVE_RESERVATIONS" | "SOLD_LOCKED" | null> {
  if (params.nextStatus === "SOLD" && params.previousStatus !== "SOLD") {
    const activeReservations = await tx.reservation.count({
      where: {
        classifiedId: params.id,
        status: {
          in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED],
        },
      },
    });

    if (activeReservations > 0) {
      return "ACTIVE_RESERVATIONS";
    }
  }

  if (params.previousStatus === "SOLD" && params.nextStatus !== "SOLD") {
    const completedReservations = await tx.reservation.count({
      where: {
        classifiedId: params.id,
        status: ReservationStatus.COMPLETED,
      },
    });

    if (completedReservations > 0) {
      return "SOLD_LOCKED";
    }
  }

  return null;
}

function knownMutationError(error: unknown): ClassifiedActionState | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return null;
  }

  if (error.code === "P2002") {
    const target = String(
      Array.isArray(error.meta?.target)
        ? error.meta.target.join(",")
        : (error.meta?.target ?? ""),
    );

    if (target.includes("vin")) return fail("VIN_TAKEN");
    if (target.includes("slug")) return fail("SLUG_TAKEN");

    return fail("DUPLICATE");
  }

  if (error.code === "P2025") {
    return fail("NOT_FOUND");
  }

  if (error.code === "P2003") {
    return fail("INVALID_INPUT");
  }

  return null;
}

interface PromotedImage {
  tempKey: string;
  finalUrl: string;
}

async function cleanupPromotedImages(
  promoted: PromotedImage[],
  correlationId: string,
): Promise<void> {
  const results = await Promise.allSettled(
    promoted.map((image) => deleteStoredImageReference(image.finalUrl)),
  );

  // Fallos absorbidos: se reportan como advertencia con conteo, sin URLs.
  reportSettledFailures(results, {
    operation: "classifieds.cleanup-promoted-images",
    correlationId,
    tags: { stage: "rollback" },
  });
}

async function cleanupTemporaryImages(
  keys: readonly string[],
  correlationId: string,
): Promise<void> {
  const results = await Promise.allSettled(
    keys
      .filter((key) => isTemporaryStorageKey(key))
      .map((key) => deleteTemporaryStorageKey(key)),
  );

  reportSettledFailures(results, {
    operation: "classifieds.cleanup-temporary-images",
    correlationId,
    tags: { stage: "rollback" },
  });
}

/** Crea un clasificado con sus imágenes en una sola transacción. */
export async function createClassifiedAction(
  _prevState: ClassifiedActionState,
  formData: FormData,
): Promise<ClassifiedActionState> {
  const correlationId = createCorrelationId();
  const denied = await readAuthorizationFailure();

  if (denied !== null) {
    return fail(denied);
  }

  let images: unknown = [];

  try {
    images = JSON.parse(readText(formData.get("images")) || "[]");
  } catch {
    return fail("INVALID_INPUT");
  }

  const raw = {
    slug: formData.get("slug"),
    title: formData.get("title"),
    description: formData.get("description"),
    vin: formData.get("vin"),
    year: readNumber(formData.get("year")),
    odoReading: readNumber(formData.get("odoReading")),
    doors: readNumber(formData.get("doors")),
    seats: readNumber(formData.get("seats")),
    price: readNumber(formData.get("price")),
    makeId: readNumber(formData.get("makeId")),
    modelId: readNumber(formData.get("modelId")),
    modelVariantId: readNullableNumber(formData.get("modelVariantId")),
    locationId: readNullableNumber(formData.get("locationId")),
    status: formData.get("status"),
    odoUnit: formData.get("odoUnit"),
    bodyType: formData.get("bodyType"),
    fuelType: formData.get("fuelType"),
    transmission: formData.get("transmission"),
    drivetrain: formData.get("drivetrain"),
    color: formData.get("color"),
    features: readText(formData.get("features"))
      .split(/[,\n]/)
      .map((feature) => feature.trim())
      .filter(Boolean)
      .slice(0, 40),
    images,
  };

  const parsed = createClassifiedSchema.safeParse(raw);

  if (!parsed.success) {
    const errors: Record<string, string> = {};

    for (const issue of parsed.error.issues) {
      const field = issue.path[0];

      if (typeof field === "string" && !(field in errors)) {
        errors[field] =
          FALLBACK_MESSAGE_CODES.find((code) => code === issue.message) ??
          "INVALID_INPUT";
      }
    }

    return fail("INVALID_INPUT", errors);
  }

  const data = parsed.data;
  const originalTempKeys = data.images.map((image) => image.src);
  const promotedImages: PromotedImage[] = [];
  const imagesForSave: Array<(typeof data.images)[number]> = [];

  try {
    for (const image of data.images) {
      const finalUrl = await promoteStoredImageReference(image.src);
      promotedImages.push({ tempKey: image.src, finalUrl });
      imagesForSave.push({ ...image, src: finalUrl });
    }
  } catch (error) {
    await cleanupPromotedImages(promotedImages, correlationId);
    await cleanupTemporaryImages(originalTempKeys, correlationId);

    const reportedId = captureUnexpectedError(error, {
      operation: "classifieds.create.promote-images",
      correlationId,
      tags: { stage: "promote" },
    });

    console.error("[classifieds] image promotion failed", reportedId);
    return fail("ERROR");
  }

  const mainIndex = Math.max(
    imagesForSave.findIndex((image) => image.isMain),
    0,
  );

  try {
    await prisma.$transaction(async (tx) => {
      await tx.classified.create({
        data: {
          slug: data.slug,
          title: data.title || null,
          description: data.description || null,
          vin: data.vin || null,
          year: data.year,
          odoReading: data.odoReading,
          doors: data.doors,
          seats: data.seats,
          price: data.price,
          makeId: data.makeId,
          modelId: data.modelId,
          modelVariantId: data.modelVariantId,
          locationId: data.locationId,
          status: data.status,
          odoUnit: data.odoUnit,
          bodyType: data.bodyType,
          fuelType: data.fuelType,
          transmission: data.transmission,
          drivetrain: data.drivetrain,
          color: data.color,
          features: data.features,
          images: {
            create: imagesForSave.map((image, index) => ({
              src: image.src,
              alt: image.alt,
              // Solo llega un thumbhash real desde la subida con bytes
              // verificados; las subidas directas a R2 usan el fallback.
              thumbhash: image.thumbhash ?? getFallbackThumbHash(),
              isMain: index === mainIndex,
            })),
          },
        },
      });
    });
  } catch (error) {
    await cleanupPromotedImages(promotedImages, correlationId);

    const known = knownMutationError(error);

    if (known) return known;

    const reportedId = captureUnexpectedError(error, {
      operation: "classifieds.create",
      correlationId,
      tags: { stage: "transaction" },
    });

    console.error("[classifieds] create classified failed", reportedId);
    return fail("ERROR");
  }

  revalidateClassifiedPaths(data.slug);

  return { success: true, message: "SUCCESS" };
}

/** Actualiza un clasificado existente y sincroniza su galería. */
export async function updateClassifiedAction(
  _prevState: ClassifiedActionState,
  formData: FormData,
): Promise<ClassifiedActionState> {
  const correlationId = createCorrelationId();
  const denied = await readAuthorizationFailure();

  if (denied !== null) {
    return fail(denied);
  }

  let images: unknown = [];

  try {
    images = JSON.parse(readText(formData.get("images")) || "[]");
  } catch {
    return fail("INVALID_INPUT");
  }

  const raw = {
    id: readNumber(formData.get("id")),
    slug: formData.get("slug"),
    title: formData.get("title"),
    description: formData.get("description"),
    vin: formData.get("vin"),
    year: readNumber(formData.get("year")),
    odoReading: readNumber(formData.get("odoReading")),
    doors: readNumber(formData.get("doors")),
    seats: readNumber(formData.get("seats")),
    price: readNumber(formData.get("price")),
    makeId: readNumber(formData.get("makeId")),
    modelId: readNumber(formData.get("modelId")),
    modelVariantId: readNullableNumber(formData.get("modelVariantId")),
    locationId: readNullableNumber(formData.get("locationId")),
    status: formData.get("status"),
    odoUnit: formData.get("odoUnit"),
    bodyType: formData.get("bodyType"),
    fuelType: formData.get("fuelType"),
    transmission: formData.get("transmission"),
    drivetrain: formData.get("drivetrain"),
    color: formData.get("color"),
    features: readText(formData.get("features"))
      .split(/[,\n]/)
      .map((feature) => feature.trim())
      .filter(Boolean)
      .slice(0, 40),
    images,
  };

  const parsed = updateClassifiedSchema.safeParse(raw);

  if (!parsed.success) {
    const errors: Record<string, string> = {};

    for (const issue of parsed.error.issues) {
      const field = issue.path[0];

      if (typeof field === "string" && !(field in errors)) {
        errors[field] =
          FALLBACK_MESSAGE_CODES.find((code) => code === issue.message) ??
          "INVALID_INPUT";
      }
    }

    return fail("INVALID_INPUT", errors);
  }

  const data = parsed.data;

  const existing = await prisma.classified.findUnique({
    where: { id: data.id },
    select: {
      slug: true,
      status: true,
      images: { select: { id: true, src: true } },
    },
  });

  if (!existing) {
    return fail("NOT_FOUND");
  }

  // Los vendidos se conservan como historial y no se editan.
  if (existing.status === "SOLD") {
    return fail("SOLD_NOT_EDITABLE");
  }

  const existingImageIds = new Set(existing.images.map((image) => image.id));
  const providedImageIds = data.images
    .map((image) => image.id)
    .filter((id): id is number => id !== null);

  // Cada imagen con ID debe pertenecer al clasificado editado.
  if (providedImageIds.some((id) => !existingImageIds.has(id))) {
    return fail("INVALID_INPUT");
  }

  const keptIds = new Set(providedImageIds);
  const removedExistingImages = existing.images.filter(
    (image) => !keptIds.has(image.id),
  );
  const newTempKeys = data.images
    .filter((image) => image.id === null)
    .map((image) => image.src);
  const promotedImages: PromotedImage[] = [];
  const imagesForSave: Array<(typeof data.images)[number]> = [];

  try {
    for (const image of data.images) {
      if (image.id !== null) {
        imagesForSave.push(image);
        continue;
      }

      const finalUrl = await promoteStoredImageReference(image.src);
      promotedImages.push({ tempKey: image.src, finalUrl });
      imagesForSave.push({ ...image, src: finalUrl });
    }
  } catch (error) {
    await cleanupPromotedImages(promotedImages, correlationId);
    await cleanupTemporaryImages(newTempKeys, correlationId);

    const reportedId = captureUnexpectedError(error, {
      operation: "classifieds.update.promote-images",
      correlationId,
      tags: { stage: "promote" },
    });

    console.error("[classifieds] image promotion failed", reportedId);
    return fail("ERROR");
  }

  const mainIndex = Math.max(
    imagesForSave.findIndex((image) => image.isMain),
    0,
  );

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.classified.findUnique({
        where: { id: data.id },
        select: { status: true },
      });

      if (!current) {
        return { kind: "NOT_FOUND" } as const;
      }

      // Guarda de transición de estado dentro de la misma transacción.
      const blocked = await readStatusTransitionBlock(tx, {
        id: data.id,
        previousStatus: current.status,
        nextStatus: data.status,
      });

      if (blocked !== null) {
        return { kind: blocked } as const;
      }

      const updated = await tx.classified.updateMany({
        where: { id: data.id, status: current.status },
        data: {
          slug: data.slug,
          title: data.title || null,
          description: data.description || null,
          vin: data.vin || null,
          year: data.year,
          odoReading: data.odoReading,
          doors: data.doors,
          seats: data.seats,
          price: data.price,
          makeId: data.makeId,
          modelId: data.modelId,
          modelVariantId: data.modelVariantId,
          locationId: data.locationId,
          status: data.status,
          odoUnit: data.odoUnit,
          bodyType: data.bodyType,
          fuelType: data.fuelType,
          transmission: data.transmission,
          drivetrain: data.drivetrain,
          color: data.color,
          features: data.features,
        },
      });

      if (updated.count !== 1) {
        return { kind: "CONFLICT" } as const;
      }

      const removedIds = existing.images
        .map((image) => image.id)
        .filter((id) => !keptIds.has(id));

      if (removedIds.length > 0) {
        await tx.image.deleteMany({
          where: { id: { in: removedIds }, classifiedId: data.id },
        });
      }

      /*
       * El índice único parcial `images_one_main_per_classified_uidx` solo
       * admite una fila con `is_main = true` por anuncio. Se desmarcan todas
       * antes de asignar la nueva principal para que reemplazarla no viole el
       * índice a mitad de la transacción.
       */
      await tx.image.updateMany({
        where: { classifiedId: data.id },
        data: { isMain: false },
      });

      for (const [index, image] of imagesForSave.entries()) {
        const payload = {
          src: image.src,
          alt: image.alt,
          isMain: index === mainIndex,
        };

        if (image.id === null) {
          await tx.image.create({
            data: {
              ...payload,
              classifiedId: data.id,
              thumbhash: image.thumbhash ?? getFallbackThumbHash(),
            },
          });
        } else {
          await tx.image.update({
            where: { id: image.id },
            data: payload,
          });
        }
      }

      return { kind: "UPDATED" } as const;
    });

    if (result.kind !== "UPDATED") {
      await cleanupPromotedImages(promotedImages, correlationId);

      if (result.kind === "NOT_FOUND") return fail("NOT_FOUND");
      if (result.kind === "ACTIVE_RESERVATIONS") {
        return fail("ACTIVE_RESERVATIONS");
      }
      if (result.kind === "SOLD_LOCKED") return fail("SOLD_LOCKED");
      if (result.kind === "CONFLICT") return fail("CONFLICT");
    }
  } catch (error) {
    await cleanupPromotedImages(promotedImages, correlationId);

    const known = knownMutationError(error);

    if (known) return known;

    const reportedId = captureUnexpectedError(error, {
      operation: "classifieds.update",
      correlationId,
      tags: { stage: "transaction" },
    });

    console.error("[classifieds] update classified failed", reportedId);
    return fail("ERROR");
  }

  // Las imágenes removidas se borran solo después del commit exitoso.
  const removedResults = await Promise.allSettled(
    removedExistingImages.map((image) => deleteStoredImageReference(image.src)),
  );

  reportSettledFailures(removedResults, {
    operation: "classifieds.cleanup-removed-images",
    correlationId,
    tags: { stage: "post-commit" },
  });

  revalidateClassifiedPaths(data.slug);

  if (existing.slug !== data.slug) {
    revalidateClassifiedPaths(existing.slug);
  }

  // Entrar en `SOLD` cambia reservas, clientes y métricas del panel. La salida
  // de `SOLD` por edición está bloqueada antes, así que no aplica aquí.
  if (data.status === "SOLD") {
    revalidateSaleSurfaces();
  }

  return { success: true, message: "SUCCESS" };
}

/**
 * Cambio rápido de estado desde el listado.
 *
 * Al marcar `SOLD` desde inventario se exige que no queden reservas activas
 * (`PENDING`/`CONFIRMED`): la venta se cierra desde `/admin/reservations` para
 * que vehículo y reservas queden coordinados en una transacción. Sin esta
 * guarda, marcar el vehículo como vendido dejaría reservas abiertas sin el
 * cierre atómico correspondiente.
 */
export async function updateClassifiedStatusAction(
  formData: FormData,
): Promise<ClassifiedActionState> {
  const correlationId = createCorrelationId();
  const denied = await readAuthorizationFailure();

  if (denied !== null) {
    return fail(denied);
  }

  const parsed = updateClassifiedStatusSchema.safeParse({
    id: readNumber(formData.get("id")),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return fail("INVALID_INPUT");
  }

  const { id, status } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.classified.findUnique({
        where: { id },
        select: { status: true, slug: true },
      });

      if (!existing) {
        return { kind: "NOT_FOUND" } as const;
      }

      // Mismo estado ⇒ éxito idempotente, sin escrituras ni revalidaciones.
      if (existing.status === status) {
        return { kind: "UNCHANGED", slug: existing.slug } as const;
      }

      const blocked = await readStatusTransitionBlock(tx, {
        id,
        previousStatus: existing.status,
        nextStatus: status,
      });

      if (blocked !== null) {
        return { kind: blocked } as const;
      }

      await tx.classified.update({
        where: { id },
        data: { status },
        select: { id: true },
      });

      return {
        kind: "UPDATED",
        slug: existing.slug,
        previousStatus: existing.status,
      } as const;
    });

    if (result.kind === "NOT_FOUND") return fail("NOT_FOUND");
    if (result.kind === "ACTIVE_RESERVATIONS") return fail("ACTIVE_RESERVATIONS");
    if (result.kind === "SOLD_LOCKED") return fail("SOLD_LOCKED");

    if (result.kind === "UPDATED") {
      revalidateClassifiedPaths(result.slug);

      // Entrar o salir de `SOLD` afecta a reservas, clientes y dashboard.
      if (status === "SOLD" || result.previousStatus === "SOLD") {
        revalidateSaleSurfaces();
      }
    }
  } catch (error) {
    const known = knownMutationError(error);

    if (known) return known;

    const reportedId = captureUnexpectedError(error, {
      operation: "classifieds.update-status",
      correlationId,
      tags: { stage: "transaction" },
    });

    console.error("[classifieds] status change failed", reportedId);
    return fail("ERROR");
  }

  return { success: true, message: "SUCCESS" };
}

/** Elimina un clasificado y limpia sus imágenes tras el commit. */
export async function deleteClassifiedAction(
  formData: FormData,
): Promise<ClassifiedActionState> {
  const correlationId = createCorrelationId();
  const denied = await readAuthorizationFailure();

  if (denied !== null) {
    return fail(denied);
  }

  const parsed = classifiedIdSchema.safeParse({
    id: readNumber(formData.get("id")),
  });

  if (!parsed.success) {
    return fail("INVALID_INPUT");
  }

  const id = parsed.data.id;
  let deletedSlug: string | null = null;
  let deletedImageSources: string[] = [];

  try {
    /*
     * Prevalidación y borrado en la misma transacción: se comprueba que no
     * existan reservas antes de mutar, de modo que `ON DELETE RESTRICT` no
     * convierta el resultado en un error genérico ni deje estados parciales.
     */
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.classified.findUnique({
        where: { id },
        select: {
          status: true,
          slug: true,
          images: { select: { src: true } },
          _count: { select: { reservations: true } },
        },
      });

      if (!existing) {
        return { kind: "NOT_FOUND" } as const;
      }

      // Los clasificados vendidos se conservan como historial: no se borran.
      if (existing.status === "SOLD") {
        return { kind: "SOLD_NOT_DELETABLE" } as const;
      }

      // Cualquier reserva (incluido historial) bloquea el borrado por RESTRICT.
      if (existing._count.reservations > 0) {
        return { kind: "HAS_RESERVATIONS" } as const;
      }

      await tx.classified.delete({ where: { id }, select: { id: true } });

      return {
        kind: "DELETED",
        slug: existing.slug,
        imageSources: existing.images.map((image) => image.src),
      } as const;
    });

    if (result.kind === "NOT_FOUND") return fail("NOT_FOUND");
    if (result.kind === "SOLD_NOT_DELETABLE") return fail("SOLD_NOT_DELETABLE");
    if (result.kind === "HAS_RESERVATIONS") return fail("HAS_RESERVATIONS");

    deletedSlug = result.slug;
    deletedImageSources = result.imageSources;
  } catch (error) {
    // RESTRICT de reservas: conflicto de integridad, no un fallo interno.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return fail("HAS_RESERVATIONS");
    }

    const known = knownMutationError(error);

    if (known) return known;

    const reportedId = captureUnexpectedError(error, {
      operation: "classifieds.delete",
      correlationId,
      tags: { stage: "transaction" },
    });

    console.error("[classifieds] delete failed", reportedId);
    return fail("ERROR");
  }

  // Best-effort: el clasificado ya está borrado; un fallo de storage no lo revierte.
  const cleanupResults = await Promise.allSettled(
    deletedImageSources.map((src) => deleteStoredImageReference(src)),
  );

  reportSettledFailures(cleanupResults, {
    operation: "classifieds.cleanup-deleted-images",
    correlationId,
    tags: { stage: "post-commit" },
  });

  if (deletedSlug !== null) {
    revalidateClassifiedPaths(deletedSlug);
  }

  return { success: true, message: "SUCCESS" };
}

/** Borrado en lote restringido a los estados DRAFT y LIVE. */
export async function deleteClassifiedsBatchAction(
  formData: FormData,
): Promise<ClassifiedActionState> {
  const correlationId = createCorrelationId();
  const denied = await readAuthorizationFailure();

  if (denied !== null) {
    return fail(denied);
  }

  let ids: unknown = [];

  try {
    ids = JSON.parse(readText(formData.get("ids")) || "[]");
  } catch {
    return fail("INVALID_INPUT");
  }

  const parsed = deleteClassifiedsBatchSchema.safeParse({ ids });

  if (!parsed.success) {
    return fail("INVALID_INPUT");
  }

  const selectedIds = parsed.data.ids;
  const deletableStatuses = new Set<string>(batchDeleteStatusValues);
  let deletedSlugs: string[] = [];
  let deletedImageSources: string[] = [];
  let deletedCount = 0;

  try {
    /*
     * Todo el lote se prevalida antes de mutar: si un solo anuncio tiene
     * reservas, no está en DRAFT/LIVE o ya no existe, no se borra nada.
     */
    const result = await prisma.$transaction(async (tx) => {
      const selected = await tx.classified.findMany({
        where: { id: { in: selectedIds } },
        select: {
          id: true,
          slug: true,
          status: true,
          images: { select: { src: true } },
          _count: { select: { reservations: true } },
        },
      });

      if (selected.length !== selectedIds.length) {
        return { kind: "INVALID_INPUT" } as const;
      }

      if (selected.some((row) => !deletableStatuses.has(row.status))) {
        return { kind: "INVALID_INPUT" } as const;
      }

      if (selected.some((row) => row._count.reservations > 0)) {
        return { kind: "HAS_RESERVATIONS" } as const;
      }

      const removed = await tx.classified.deleteMany({
        where: {
          id: { in: selectedIds },
          status: { in: [...batchDeleteStatusValues] },
        },
      });

      if (removed.count === 0) {
        return { kind: "INVALID_INPUT" } as const;
      }

      return {
        kind: "DELETED",
        count: removed.count,
        slugs: selected.map((row) => row.slug),
        imageSources: selected.flatMap((row) =>
          row.images.map((image) => image.src),
        ),
      } as const;
    });

    if (result.kind === "INVALID_INPUT") return fail("INVALID_INPUT");
    if (result.kind === "HAS_RESERVATIONS") return fail("HAS_RESERVATIONS");

    deletedCount = result.count;
    deletedSlugs = result.slugs;
    deletedImageSources = result.imageSources;
  } catch (error) {
    // RESTRICT de reservas: conflicto de integridad, no un fallo interno.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return fail("HAS_RESERVATIONS");
    }

    const known = knownMutationError(error);

    if (known) return known;

    const reportedId = captureUnexpectedError(error, {
      operation: "classifieds.delete-batch",
      correlationId,
      tags: { stage: "transaction" },
    });

    console.error("[classifieds] batch delete failed", reportedId);
    return fail("ERROR");
  }

  // Best-effort: el lote ya está borrado; un fallo de storage no lo revierte.
  const cleanupResults = await Promise.allSettled(
    deletedImageSources.map((src) => deleteStoredImageReference(src)),
  );

  reportSettledFailures(cleanupResults, {
    operation: "classifieds.cleanup-batch-deleted-images",
    correlationId,
    tags: { stage: "post-commit" },
  });

  revalidateClassifiedPaths();

  for (const locale of routing.locales) {
    for (const slug of deletedSlugs) {
      revalidatePath(
        getPathname({ href: routes.singleClassified(slug), locale }),
      );
    }
  }

  return { success: true, message: "SUCCESS", deletedCount };
}

export type VinDecodeMessageCode =
  | "INVALID_VIN"
  | "DECODE_FAILED"
  | "UNAUTHORIZED";

export interface VinDecodeActionState {
  success: boolean;
  message: VinDecodeMessageCode | "";
  /** VIN normalizado que se consultó (mayúsculas, sin espacios). */
  vin: string;
  data: VinDecodedData | null;
  warnings: string[];
}

/**
 * Decodifica un VIN con NHTSA vPIC como asistencia. No lanza excepciones y no
 * modifica datos: devuelve valores normalizados o un código localizable.
 */
export async function decodeVinAction(
  vin: string,
): Promise<VinDecodeActionState> {
  // Acción de solo lectura: cualquier denegación se comunica como UNAUTHORIZED
  // para no ampliar el contrato del decodificador con un estado de rol.
  const denied = await readAuthorizationFailure();

  if (denied !== null) {
    return {
      success: false,
      message: "UNAUTHORIZED",
      vin: vin.trim().toUpperCase(),
      data: null,
      warnings: [],
    };
  }

  const result = await decodeVin(vin);

  if (!result.success) {
    return {
      success: false,
      message:
        result.error === "INVALID_VIN" ? "INVALID_VIN" : "DECODE_FAILED",
      vin: result.vin,
      data: null,
      warnings: result.warnings,
    };
  }

  return {
    success: true,
    message: "",
    vin: result.vin,
    data: result.data,
    warnings: result.warnings,
  };
}
