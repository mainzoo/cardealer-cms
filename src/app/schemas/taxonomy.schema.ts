import { z } from "zod";
import { getValidMakeImageSrc } from "@/lib/make-logos";

/**
 * Límites alineados con el esquema Prisma existente. `Make.image` es
 * obligatorio en la base de datos: cuando el formulario se deja vacío, la
 * acción rellena el valor con la URL de `make-logos.ts`.
 */
export const TAXONOMY_NAME_MAX_LENGTH = 120;
export const TAXONOMY_IMAGE_MAX_LENGTH = 2048;
export const MODEL_VARIANT_YEAR_MIN = 1900;
export const MODEL_VARIANT_YEAR_MAX = 2100;

/** Mensajes Zod que se traducen a códigos de error específicos en las acciones. */
const ERROR_MESSAGE_YEAR_RANGE = "INVALID_YEAR_RANGE";

const positiveIdSchema = z
  .number()
  .int({ message: "INVALID_INPUT" })
  .positive({ message: "INVALID_INPUT" });

const taxonomyNameSchema = z
  .string()
  .trim()
  .min(1, { message: "INVALID_INPUT" })
  .max(TAXONOMY_NAME_MAX_LENGTH, { message: "INVALID_INPUT" });

/**
 * Acepta cadena vacía (fallback automático) o una URL/ruta válida según las
 * reglas ya usadas por los logos de marca.
 */
const makeImageSchema = z
  .string()
  .trim()
  .max(TAXONOMY_IMAGE_MAX_LENGTH, { message: "INVALID_IMAGE" })
  .refine((value) => value === "" || getValidMakeImageSrc(value) !== null, {
    message: "INVALID_IMAGE",
  });

const makeFieldsSchema = z.object({
  name: taxonomyNameSchema,
  image: makeImageSchema,
});

const modelFieldsSchema = z.object({
  name: taxonomyNameSchema,
  makeId: positiveIdSchema,
});

const modelVariantFieldsSchema = z
  .object({
    name: taxonomyNameSchema,
    modelId: positiveIdSchema,
    yearStart: z
      .number()
      .int({ message: "INVALID_INPUT" })
      .min(MODEL_VARIANT_YEAR_MIN, { message: ERROR_MESSAGE_YEAR_RANGE })
      .max(MODEL_VARIANT_YEAR_MAX, { message: ERROR_MESSAGE_YEAR_RANGE }),
    yearEnd: z
      .number()
      .int({ message: "INVALID_INPUT" })
      .min(MODEL_VARIANT_YEAR_MIN, { message: ERROR_MESSAGE_YEAR_RANGE })
      .max(MODEL_VARIANT_YEAR_MAX, { message: ERROR_MESSAGE_YEAR_RANGE }),
  })
  .refine((value) => value.yearEnd >= value.yearStart, {
    message: ERROR_MESSAGE_YEAR_RANGE,
    path: ["yearEnd"],
  });

export const createMakeSchema = makeFieldsSchema;

export const updateMakeSchema = makeFieldsSchema.extend({
  id: positiveIdSchema,
});

export const createModelSchema = modelFieldsSchema;

export const updateModelSchema = modelFieldsSchema.extend({
  id: positiveIdSchema,
});

export const createModelVariantSchema = modelVariantFieldsSchema;

export const updateModelVariantSchema = modelVariantFieldsSchema.extend({
  id: positiveIdSchema,
});

export const deleteTaxonomySchema = z.object({
  id: positiveIdSchema,
});

export type CreateMakeInput = z.infer<typeof createMakeSchema>;
export type UpdateMakeInput = z.infer<typeof updateMakeSchema>;
export type CreateModelInput = z.infer<typeof createModelSchema>;
export type UpdateModelInput = z.infer<typeof updateModelSchema>;
export type CreateModelVariantInput = z.infer<typeof createModelVariantSchema>;
export type UpdateModelVariantInput = z.infer<typeof updateModelVariantSchema>;
