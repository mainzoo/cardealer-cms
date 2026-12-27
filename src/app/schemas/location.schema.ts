import { z } from "zod";

const phonePattern = /^\+?[\d\s().-]{7,30}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const locationPhoneSchema = z.object({
  label: z.string().trim().min(1, { message: "INVALID_INPUT" }).max(80, {
    message: "INVALID_INPUT",
  }),
  number: z
    .string()
    .trim()
    .regex(phonePattern, { message: "INVALID_PHONE" }),
  isWhatsapp: z.boolean(),
  isPrimary: z.boolean(),
});

/** Contrato común de alta/edición. `isActive` no se edita desde el formulario. */
const locationFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { message: "INVALID_INPUT" })
    .max(120, { message: "INVALID_INPUT" }),
  slug: z
    .string()
    .trim()
    .min(3, { message: "INVALID_SLUG" })
    .max(120, { message: "INVALID_SLUG" })
    .regex(slugPattern, { message: "INVALID_SLUG" }),
  address: z
    .string()
    .trim()
    .min(1, { message: "INVALID_INPUT" })
    .max(200, { message: "INVALID_INPUT" }),
  city: z
    .string()
    .trim()
    .min(1, { message: "INVALID_INPUT" })
    .max(100, { message: "INVALID_INPUT" }),
  state: z
    .string()
    .trim()
    .min(1, { message: "INVALID_INPUT" })
    .max(100, { message: "INVALID_INPUT" }),
  zipCode: z.string().trim().max(20, { message: "INVALID_INPUT" }),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, { message: "INVALID_INPUT" }),
  phones: z.array(locationPhoneSchema).max(5, { message: "INVALID_INPUT" }),
  businessHours: z.string().trim().max(500, { message: "INVALID_INPUT" }),
  email: z
    .string()
    .trim()
    .max(200, { message: "INVALID_INPUT" })
    .refine((value) => value === "" || emailPattern.test(value), {
      message: "INVALID_EMAIL",
    }),
  timezone: z.string().trim().max(100, { message: "INVALID_INPUT" }),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});

export const createLocationSchema = locationFieldsSchema;

export const updateLocationSchema = locationFieldsSchema.extend({
  id: z.number().int().positive(),
});

export const updateLocationStatusSchema = z.object({
  id: z.number().int().positive(),
  isActive: z.boolean(),
});

export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
