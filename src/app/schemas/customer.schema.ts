import type { CustomerStatus } from "@prisma/client";
import { z } from "zod";

const phonePattern = /^\+?[\d\s().-]{7,30}$/;

export const customerStatusValues = [
  "ACTIVE",
  "INACTIVE",
] as const satisfies readonly CustomerStatus[];

export const updateCustomerStatusSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(customerStatusValues),
});

export const customerSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, { message: "FIRST_NAME_REQUIRED" })
    .max(80, { message: "INVALID_INPUT" }),
  lastName: z
    .string()
    .trim()
    .min(1, { message: "LAST_NAME_REQUIRED" })
    .max(80, { message: "INVALID_INPUT" }),
  email: z
    .string()
    .trim()
    .email({ message: "INVALID_EMAIL" })
    .max(200, { message: "INVALID_EMAIL" }),
  phone: z
    .string()
    .trim()
    .refine((value) => value === "" || phonePattern.test(value), {
      message: "INVALID_PHONE",
    })
    .optional(),
});

export type CustomerInput = z.infer<typeof customerSchema>;

/**
 * Edición acotada desde el directorio administrativo.
 * No incluye `status`, ventas, reservas ni historial.
 */
export const updateCustomerProfileSchema = customerSchema.extend({
  id: z.number().int().positive(),
});

export type UpdateCustomerProfileInput = z.infer<
  typeof updateCustomerProfileSchema
>;
