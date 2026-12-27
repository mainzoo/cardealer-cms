import { z } from "zod";
import { normalizeEmail } from "@/lib/normalize-email";

/** Límites alineados con `users.email` y `users.hash_password`. */
export const USER_PASSWORD_MAX_LENGTH = 200;
export const USER_PASSWORD_MIN_LENGTH = 10;

const currentPasswordSchema = z
  .string()
  .min(1, { message: "CURRENT_PASSWORD_REQUIRED" })
  .max(USER_PASSWORD_MAX_LENGTH, { message: "INVALID_INPUT" });

/**
 * Política explícita de la nueva contraseña: longitud mínima y al menos una
 * minúscula, una mayúscula, un dígito y un símbolo.
 */
const newPasswordSchema = z
  .string()
  .min(USER_PASSWORD_MIN_LENGTH, { message: "PASSWORD_POLICY" })
  .max(USER_PASSWORD_MAX_LENGTH, { message: "PASSWORD_POLICY" })
  .regex(/[a-z]/, { message: "PASSWORD_POLICY" })
  .regex(/[A-Z]/, { message: "PASSWORD_POLICY" })
  .regex(/\d/, { message: "PASSWORD_POLICY" })
  .regex(/[^A-Za-z0-9]/, { message: "PASSWORD_POLICY" });

export const updateUserEmailSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { message: "EMAIL_REQUIRED" })
    .email({ message: "INVALID_EMAIL" })
    .max(200, { message: "INVALID_EMAIL" })
    .transform((value) => normalizeEmail(value)),
  currentPassword: currentPasswordSchema,
});

export const updateUserPasswordSchema = z
  .object({
    currentPassword: currentPasswordSchema,
    newPassword: newPasswordSchema,
    confirmPassword: z
      .string()
      .min(1, { message: "PASSWORD_MISMATCH" })
      .max(USER_PASSWORD_MAX_LENGTH, { message: "PASSWORD_MISMATCH" }),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "PASSWORD_MISMATCH",
    path: ["confirmPassword"],
  });

export type UpdateUserEmailInput = z.infer<typeof updateUserEmailSchema>;
export type UpdateUserPasswordInput = z.infer<typeof updateUserPasswordSchema>;
