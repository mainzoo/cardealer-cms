import type { CustomerStatus } from "@prisma/client";
import { z } from "zod";

const phonePattern = /^\+?[\d\s().-]{7,30}$/;

export const customerStatusValues = [
  "INTERESTED",
  "CONTACTED",
  "PURCHASED",
  "COLD",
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

export function normalizeCustomerEmail(email: string): string {
  return email.trim().toLowerCase();
}
