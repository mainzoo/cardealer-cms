import { z } from "zod";

export const signInSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { message: "EMAIL_REQUIRED" })
    .email({ message: "INVALID_EMAIL" })
    .max(200, { message: "INVALID_EMAIL" }),
  password: z
    .string()
    .min(1, { message: "PASSWORD_REQUIRED" })
    .max(200, { message: "INVALID_PASSWORD" }),
});

export type SignInInput = z.infer<typeof signInSchema>;
