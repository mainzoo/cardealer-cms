import { z } from "zod";
import type {
  BodyType,
  ClassifiedStatus,
  Color,
  Drivetrain,
  FuelType,
  OdoUnit,
  Transmission,
} from "@prisma/client";
import {
  MAX_THUMBHASH_LENGTH,
  isStoredImageReference,
  isTemporaryStorageKey,
  isThumbHashString,
} from "@/lib/storage/types";

export const classifiedStatusValues = [
  "LIVE",
  "DRAFT",
  "SOLD",
] as const satisfies readonly ClassifiedStatus[];

/**
 * Estados iniciales permitidos al crear un anuncio. `SOLD` solo se alcanza
 * mediante el cierre transaccional de una reserva.
 */
export const createClassifiedStatusValues = [
  "LIVE",
  "DRAFT",
] as const satisfies readonly ClassifiedStatus[];

/** Máximo de imágenes permitidas por clasificado. */
export const MAX_CLASSIFIED_IMAGES = 20;

export const odoUnitValues = [
  "MILES",
  "KILOMETERS",
] as const satisfies readonly OdoUnit[];

export const bodyTypeValues = [
  "SEDAN",
  "SUV",
  "TRUCK",
  "COUPE",
  "CONVERTIBLE",
  "HATCHBACK",
  "WAGON",
  "VAN",
  "MINIVAN",
] as const satisfies readonly BodyType[];

export const fuelTypeValues = [
  "GASOLINE",
  "DIESEL",
  "ELECTRIC",
  "HYBRID",
  "PLUG_IN_HYBRID",
] as const satisfies readonly FuelType[];

export const transmissionValues = [
  "AUTOMATIC",
  "MANUAL",
] as const satisfies readonly Transmission[];

export const drivetrainValues = [
  "FWD",
  "RWD",
  "AWD",
  "FOUR_WD",
] as const satisfies readonly Drivetrain[];

export const colorValues = [
  "BLACK",
  "WHITE",
  "SILVER",
  "GRAY",
  "RED",
  "BLUE",
  "BROWN",
  "GREEN",
  "BEIGE",
  "GOLD",
  "YELLOW",
  "ORANGE",
  "PURPLE",
] as const satisfies readonly Color[];

const currentYear = new Date().getFullYear();

const temporaryImageSrcSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(isTemporaryStorageKey, { message: "INVALID_IMAGE_REFERENCE" });

const thumbhashSchema = z
  .string()
  .trim()
  .max(MAX_THUMBHASH_LENGTH, { message: "INVALID_INPUT" })
  .refine(isThumbHashString, { message: "INVALID_INPUT" });

const classifiedImageSchema = z.object({
  src: temporaryImageSrcSchema,
  alt: z
    .string()
    .trim()
    .min(1, { message: "IMAGE_ALT_REQUIRED" })
    .max(160, { message: "INVALID_INPUT" }),
  isMain: z.boolean(),
  /**
   * Opcional: solo llega cuando el servidor pudo calcular un thumbhash real
   * sobre bytes verificados. Las subidas directas a R2 lo omiten y el alta
   * aplica el fallback.
   */
  thumbhash: thumbhashSchema.optional(),
});

/** Campos compartidos entre el alta (servidor) y el formulario (cliente). */
const classifiedScalarShape = {
  slug: z
    .string()
    .trim()
    .min(3, { message: "SLUG_REQUIRED" })
    .max(120, { message: "INVALID_SLUG" })
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: "INVALID_SLUG" }),
  title: z.string().trim().max(160, { message: "INVALID_INPUT" }),
  description: z.string().trim().max(5000, { message: "INVALID_INPUT" }),
  vin: z.string().trim().max(32, { message: "INVALID_INPUT" }),
  year: z
    .number()
    .int()
    .min(1900, { message: "INVALID_NUMBER" })
    .max(currentYear + 1, { message: "INVALID_NUMBER" }),
  odoReading: z
    .number()
    .int()
    .min(0, { message: "INVALID_NUMBER" })
    .max(2_000_000, { message: "INVALID_NUMBER" }),
  doors: z
    .number()
    .int()
    .min(1, { message: "INVALID_NUMBER" })
    .max(6, { message: "INVALID_NUMBER" }),
  seats: z
    .number()
    .int()
    .min(1, { message: "INVALID_NUMBER" })
    .max(9, { message: "INVALID_NUMBER" }),
  price: z
    .number()
    .int()
    .min(0, { message: "INVALID_NUMBER" })
    .max(100_000_000, { message: "INVALID_NUMBER" }),
  makeId: z.number().int().positive(),
  modelId: z.number().int().positive(),
  modelVariantId: z.number().int().positive().nullable(),
  locationId: z.number().int().positive().nullable(),
  status: z.enum(classifiedStatusValues),
  odoUnit: z.enum(odoUnitValues),
  bodyType: z.enum(bodyTypeValues),
  fuelType: z.enum(fuelTypeValues),
  transmission: z.enum(transmissionValues),
  drivetrain: z.enum(drivetrainValues),
  color: z.enum(colorValues),
} as const;

/** Contrato que valida el Server Action antes de escribir en Prisma. */
export const createClassifiedSchema = z.object({
  ...classifiedScalarShape,
  status: z.enum(createClassifiedStatusValues),
  features: z
    .array(z.string().trim().min(1).max(80))
    .max(40, { message: "INVALID_INPUT" }),
  images: z
    .array(classifiedImageSchema)
    .min(1, { message: "IMAGE_REQUIRED" })
    .max(MAX_CLASSIFIED_IMAGES, { message: "IMAGE_LIMIT" }),
});

/** Contrato del formulario: las features llegan como texto separado por comas. */
export const classifiedFormSchema = z.object({
  ...classifiedScalarShape,
  featuresText: z.string().trim().max(600, { message: "INVALID_INPUT" }),
});

export const updateClassifiedStatusSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(classifiedStatusValues),
});

export const classifiedIdSchema = z.object({
  id: z.number().int().positive(),
});

export const deleteClassifiedsBatchSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1, { message: "SELECTION_REQUIRED" })
    .max(100, { message: "INVALID_INPUT" }),
});

export const batchDeleteStatusValues = ["DRAFT", "LIVE"] as const;

/** Imagen enviada al actualizar: `id` null indica imagen nueva temporal. */
export const classifiedImageUpdateSchema = z.object({
  id: z.number().int().positive().nullable(),
  src: z.string().trim().max(2048),
  alt: z
    .string()
    .trim()
    .min(1, { message: "IMAGE_ALT_REQUIRED" })
    .max(160, { message: "INVALID_INPUT" }),
  isMain: z.boolean(),
  /** Solo se usa al crear imágenes nuevas (temporal); las existentes lo omiten. */
  thumbhash: thumbhashSchema.optional(),
});

/** Contrato del Server Action de edición. */
export const updateClassifiedSchema = z
  .object({
    id: z.number().int().positive(),
    ...classifiedScalarShape,
    features: z
      .array(z.string().trim().min(1).max(80))
      .max(40, { message: "INVALID_INPUT" }),
    images: z
      .array(classifiedImageUpdateSchema)
      .min(1, { message: "IMAGE_REQUIRED" })
      .max(MAX_CLASSIFIED_IMAGES, { message: "IMAGE_LIMIT" }),
  })
  .superRefine((value, ctx) => {
    value.images.forEach((image, index) => {
      const valid =
        image.id === null
          ? isTemporaryStorageKey(image.src)
          : isStoredImageReference(image.src);

      if (!valid) {
        ctx.addIssue({
          code: "custom",
          path: ["images", index, "src"],
          message: "INVALID_IMAGE_REFERENCE",
        });
      }
    });
  });

export type UpdateClassifiedInput = z.infer<typeof updateClassifiedSchema>;

export type CreateClassifiedInput = z.infer<typeof createClassifiedSchema>;
export type ClassifiedFormValues = z.infer<typeof classifiedFormSchema>;
export type ClassifiedValidationCode =
  | "SLUG_REQUIRED"
  | "INVALID_SLUG"
  | "INVALID_NUMBER"
  | "INVALID_IMAGE_URL"
  | "INVALID_IMAGE_REFERENCE"
  | "IMAGE_ALT_REQUIRED"
  | "IMAGE_REQUIRED"
  | "IMAGE_LIMIT"
  | "SELECTION_REQUIRED"
  | "INVALID_INPUT";
