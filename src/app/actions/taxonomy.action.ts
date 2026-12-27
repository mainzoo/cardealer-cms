"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import {
  createMakeSchema,
  createModelSchema,
  createModelVariantSchema,
  deleteTaxonomySchema,
  updateMakeSchema,
  updateModelSchema,
  updateModelVariantSchema,
} from "@/app/schemas/taxonomy.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import { getCarLogoDatasetUrl, getValidMakeImageSrc } from "@/lib/make-logos";
import { prisma } from "@/lib/prisma";

export type TaxonomyMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "INVALID_IMAGE"
  | "INVALID_YEAR_RANGE"
  | "INVALID_PARENT"
  | "NOT_FOUND"
  | "DUPLICATE_NAME"
  | "HAS_MODELS"
  | "HAS_VARIANTS"
  | "HAS_CLASSIFIEDS"
  | "CONFLICT"
  | "ERROR";

export interface TaxonomyActionState {
  success: boolean;
  message: TaxonomyMessageCode;
}

function fail(message: TaxonomyMessageCode): TaxonomyActionState {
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

function readText(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

function readNumber(value: FormDataEntryValue | null): number {
  if (typeof value !== "string" || value.trim() === "") {
    return Number.NaN;
  }

  return Number(value);
}

function readId(formData: FormData): number {
  return readNumber(formData.get("id"));
}

/**
 * Prisma 7 puede reportar el detalle del `P2002` en `meta.target` o, con el
 * driver adapter de PostgreSQL, en `meta.driverAdapterError.cause.constraint.index`.
 * Se recogen ambas formas y el mensaje como último recurso.
 */
function readUniqueTargets(
  error: Prisma.PrismaClientKnownRequestError,
): string[] {
  const targets: string[] = [];
  const meta = error.meta as Record<string, unknown> | undefined;
  const target = meta?.target;

  if (Array.isArray(target)) targets.push(target.join(","));
  else if (typeof target === "string") targets.push(target);

  const driverAdapterError = meta?.driverAdapterError as
    | { cause?: { constraint?: { index?: unknown } } }
    | undefined;
  const index = driverAdapterError?.cause?.constraint?.index;

  if (typeof index === "string") targets.push(index);

  targets.push(error.message);
  return targets;
}

/**
 * Solo traduce los índices únicos conocidos de la taxonomía. Cualquier otro
 * `P2002` se considera un error inesperado y se registra en servidor.
 */
function isUniqueConflict(
  error: unknown,
  indexes: readonly string[],
  fields: readonly string[],
): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;

  const values = readUniqueTargets(error).map((value) => value.toLowerCase());

  if (values.some((value) => indexes.includes(value))) return true;

  const tokens = new Set(
    values.flatMap((value) => value.split(/[^a-z0-9_]+/).filter(Boolean)),
  );

  return fields.every((field) => tokens.has(field));
}

function revalidateTaxonomyPaths(): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.settings, locale }));
    revalidatePath(
      getPathname({ href: routes.admin.settingsTaxonomy, locale }),
    );
    revalidatePath(getPathname({ href: routes.admin.classifieds, locale }));
    revalidatePath(getPathname({ href: routes.home, locale }));
    revalidatePath(getPathname({ href: routes.inventory, locale }));
  }
}

function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  );
}

function isForeignKeyViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2003"
  );
}

function isTransactionConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2034"
  );
}

/** Serializa las lecturas de conteo con el borrado para evitar carreras. */
const DELETE_TRANSACTION_OPTIONS = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
} as const;

function resolveMakeImage(name: string, rawImage: string): string {
  return rawImage === ""
    ? getCarLogoDatasetUrl(name)
    : (getValidMakeImageSrc(rawImage) ?? getCarLogoDatasetUrl(name));
}

// --- Make ------------------------------------------------------------------

export async function createMakeAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = createMakeSchema.safeParse({
    name: readText(formData.get("name")),
    image: readText(formData.get("image")),
  });
  if (!parsed.success) {
    return fail(
      parsed.error.issues.some((issue) => issue.message === "INVALID_IMAGE")
        ? "INVALID_IMAGE"
        : "INVALID_INPUT",
    );
  }

  try {
    await prisma.make.create({
      data: {
        name: parsed.data.name,
        image: resolveMakeImage(parsed.data.name, parsed.data.image),
      },
      select: { id: true },
    });

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isUniqueConflict(error, ["makes_name_key"], ["name"])) {
      return fail("DUPLICATE_NAME");
    }

    console.error("[taxonomy] createMakeAction failed", error);
    return fail("ERROR");
  }
}

export async function updateMakeAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = updateMakeSchema.safeParse({
    id: readId(formData),
    name: readText(formData.get("name")),
    image: readText(formData.get("image")),
  });
  if (!parsed.success) {
    return fail(
      parsed.error.issues.some((issue) => issue.message === "INVALID_IMAGE")
        ? "INVALID_IMAGE"
        : "INVALID_INPUT",
    );
  }

  const { id, name, image: rawImage } = parsed.data;

  try {
    await prisma.make.update({
      where: { id },
      data: { name, image: resolveMakeImage(name, rawImage) },
      select: { id: true },
    });

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isRecordNotFound(error)) return fail("NOT_FOUND");

    if (isUniqueConflict(error, ["makes_name_key"], ["name"])) {
      return fail("DUPLICATE_NAME");
    }

    console.error("[taxonomy] updateMakeAction failed", error);
    return fail("ERROR");
  }
}


export async function deleteMakeAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = deleteTaxonomySchema.safeParse({ id: readId(formData) });
  if (!parsed.success) return fail("INVALID_INPUT");

  const { id } = parsed.data;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const make = await tx.make.findUnique({
        where: { id },
        select: {
          _count: { select: { models: true, classifieds: true } },
        },
      });

      if (!make) return fail("NOT_FOUND");
      if (make._count.models > 0) return fail("HAS_MODELS");
      if (make._count.classifieds > 0) return fail("HAS_CLASSIFIEDS");

      const deleted = await tx.make.deleteMany({ where: { id } });
      if (deleted.count !== 1) return fail("NOT_FOUND");

      return null;
    }, DELETE_TRANSACTION_OPTIONS);

    if (outcome !== null) return outcome;

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isForeignKeyViolation(error) || isTransactionConflict(error)) {
      return fail("CONFLICT");
    }

    console.error("[taxonomy] deleteMakeAction failed", error);
    return fail("ERROR");
  }
}

// --- Model -----------------------------------------------------------------

export async function createModelAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = createModelSchema.safeParse({
    name: readText(formData.get("name")),
    makeId: readNumber(formData.get("makeId")),
  });
  if (!parsed.success) return fail("INVALID_INPUT");

  const { name, makeId } = parsed.data;

  try {
    const make = await prisma.make.findUnique({
      where: { id: makeId },
      select: { id: true },
    });
    if (!make) return fail("INVALID_PARENT");

    await prisma.model.create({
      data: { name, makeId },
      select: { id: true },
    });

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isForeignKeyViolation(error)) return fail("INVALID_PARENT");

    if (
      isUniqueConflict(error, ["models_name_make_id_key"], [
        "name",
        "makeid",
      ])
    ) {
      return fail("DUPLICATE_NAME");
    }

    console.error("[taxonomy] createModelAction failed", error);
    return fail("ERROR");
  }
}

export async function updateModelAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = updateModelSchema.safeParse({
    id: readId(formData),
    name: readText(formData.get("name")),
    makeId: readNumber(formData.get("makeId")),
  });
  if (!parsed.success) return fail("INVALID_INPUT");

  const { id, name, makeId } = parsed.data;

  try {
    const make = await prisma.make.findUnique({
      where: { id: makeId },
      select: { id: true },
    });
    if (!make) return fail("INVALID_PARENT");

    await prisma.model.update({
      where: { id },
      data: { name, makeId },
      select: { id: true },
    });

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isRecordNotFound(error)) return fail("NOT_FOUND");
    if (isForeignKeyViolation(error)) return fail("INVALID_PARENT");

    if (
      isUniqueConflict(error, ["models_name_make_id_key"], [
        "name",
        "makeid",
      ])
    ) {
      return fail("DUPLICATE_NAME");
    }

    console.error("[taxonomy] updateModelAction failed", error);
    return fail("ERROR");
  }
}


export async function deleteModelAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = deleteTaxonomySchema.safeParse({ id: readId(formData) });
  if (!parsed.success) return fail("INVALID_INPUT");

  const { id } = parsed.data;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const model = await tx.model.findUnique({
        where: { id },
        select: {
          _count: { select: { modelVariants: true, classifieds: true } },
        },
      });

      if (!model) return fail("NOT_FOUND");
      if (model._count.modelVariants > 0) return fail("HAS_VARIANTS");
      if (model._count.classifieds > 0) return fail("HAS_CLASSIFIEDS");

      const deleted = await tx.model.deleteMany({ where: { id } });
      if (deleted.count !== 1) return fail("NOT_FOUND");

      return null;
    }, DELETE_TRANSACTION_OPTIONS);

    if (outcome !== null) return outcome;

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isForeignKeyViolation(error) || isTransactionConflict(error)) {
      return fail("CONFLICT");
    }

    console.error("[taxonomy] deleteModelAction failed", error);
    return fail("ERROR");
  }
}

// --- ModelVariant ----------------------------------------------------------

export async function createModelVariantAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = createModelVariantSchema.safeParse({
    name: readText(formData.get("name")),
    modelId: readNumber(formData.get("modelId")),
    yearStart: readNumber(formData.get("yearStart")),
    yearEnd: readNumber(formData.get("yearEnd")),
  });
  if (!parsed.success) {
    return fail(
      parsed.error.issues.some(
        (issue) => issue.message === "INVALID_YEAR_RANGE",
      )
        ? "INVALID_YEAR_RANGE"
        : "INVALID_INPUT",
    );
  }

  const { name, modelId, yearStart, yearEnd } = parsed.data;

  try {
    const model = await prisma.model.findUnique({
      where: { id: modelId },
      select: { id: true },
    });
    if (!model) return fail("INVALID_PARENT");

    await prisma.modelVariant.create({
      data: { name, modelId, yearStart, yearEnd },
      select: { id: true },
    });

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isForeignKeyViolation(error)) return fail("INVALID_PARENT");

    if (
      isUniqueConflict(error, ["model_variants_name_model_id_key"], [
        "name",
        "modelid",
      ])
    ) {
      return fail("DUPLICATE_NAME");
    }

    console.error("[taxonomy] createModelVariantAction failed", error);
    return fail("ERROR");
  }
}


export async function updateModelVariantAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = updateModelVariantSchema.safeParse({
    id: readId(formData),
    name: readText(formData.get("name")),
    modelId: readNumber(formData.get("modelId")),
    yearStart: readNumber(formData.get("yearStart")),
    yearEnd: readNumber(formData.get("yearEnd")),
  });
  if (!parsed.success) {
    return fail(
      parsed.error.issues.some(
        (issue) => issue.message === "INVALID_YEAR_RANGE",
      )
        ? "INVALID_YEAR_RANGE"
        : "INVALID_INPUT",
    );
  }

  const { id, name, modelId, yearStart, yearEnd } = parsed.data;

  try {
    const model = await prisma.model.findUnique({
      where: { id: modelId },
      select: { id: true },
    });
    if (!model) return fail("INVALID_PARENT");

    await prisma.modelVariant.update({
      where: { id },
      data: { name, modelId, yearStart, yearEnd },
      select: { id: true },
    });

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isRecordNotFound(error)) return fail("NOT_FOUND");
    if (isForeignKeyViolation(error)) return fail("INVALID_PARENT");

    if (
      isUniqueConflict(error, ["model_variants_name_model_id_key"], [
        "name",
        "modelid",
      ])
    ) {
      return fail("DUPLICATE_NAME");
    }

    console.error("[taxonomy] updateModelVariantAction failed", error);
    return fail("ERROR");
  }
}

export async function deleteModelVariantAction(
  formData: FormData,
): Promise<TaxonomyActionState> {
  const denied = await readAuthorizationFailure();
  if (denied !== null) return fail(denied);

  const parsed = deleteTaxonomySchema.safeParse({ id: readId(formData) });
  if (!parsed.success) return fail("INVALID_INPUT");

  const { id } = parsed.data;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const variant = await tx.modelVariant.findUnique({
        where: { id },
        select: { _count: { select: { classifieds: true } } },
      });

      if (!variant) return fail("NOT_FOUND");
      if (variant._count.classifieds > 0) return fail("HAS_CLASSIFIEDS");

      const deleted = await tx.modelVariant.deleteMany({ where: { id } });
      if (deleted.count !== 1) return fail("NOT_FOUND");

      return null;
    }, DELETE_TRANSACTION_OPTIONS);

    if (outcome !== null) return outcome;

    revalidateTaxonomyPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isForeignKeyViolation(error) || isTransactionConflict(error)) {
      return fail("CONFLICT");
    }

    console.error("[taxonomy] deleteModelVariantAction failed", error);
    return fail("ERROR");
  }
}

