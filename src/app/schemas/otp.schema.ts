import { z } from "zod";

export const OneTimePasswordSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, { message: "CODE_REQUIRED" })
    .regex(/^\d{6}$/, { message: "INVALID_CODE" }),
});

export type OneTimePasswordInput = z.infer<typeof OneTimePasswordSchema>;

/** Códigos de validación emitidos por el esquema (se traducen en la UI). */
export type OtpValidationCode = "CODE_REQUIRED" | "INVALID_CODE";
