"use server";

import { auth } from "@/auth";
import {
  OneTimePasswordSchema,
  type OtpValidationCode,
} from "@/app/schemas/otp.schema";
import {
  completeChallenge,
  issueChallenge,
  type ChallengeStatus,
} from "@/lib/otp";
import { routing, type Locale } from "@/i18n/routing";

export type ChallengeMessageCode =
  | ChallengeStatus
  | OtpValidationCode
  | "RESENT"
  | "ERROR";

export interface ChallengeActionState {
  success: boolean;
  message: ChallengeMessageCode | "";
}

const validationMessageCodes = [
  "CODE_REQUIRED",
  "INVALID_CODE",
] as const satisfies readonly ChallengeMessageCode[];

function isValidationMessageCode(
  value: string | undefined,
): value is OtpValidationCode {
  return validationMessageCodes.some((code) => code === value);
}

function resolveLocale(value: FormDataEntryValue | null): Locale {
  return typeof value === "string" && routing.locales.includes(value as Locale)
    ? (value as Locale)
    : routing.defaultLocale;
}

/**
 * Reenvía un código OTP al correo del usuario autenticado.
 *
 * El estado devuelto solo contiene primitivos, de modo que es serializable
 * entre el servidor y el cliente.
 */
export async function resendChallengeAction(
  _prevState: ChallengeActionState,
  formData: FormData,
): Promise<ChallengeActionState> {
  const session = await auth();
  const userId = session?.user?.id;
  const email = session?.user?.email;

  if (typeof userId !== "string" || typeof email !== "string") {
    return { success: false, message: "SESSION_NOT_FOUND" };
  }

  try {
    await issueChallenge(userId, email, resolveLocale(formData.get("locale")));
    return { success: true, message: "RESENT" };
  } catch (error) {
    console.error("[auth] resendChallengeAction failed", error);
    return { success: false, message: "ERROR" };
  }
}

/** Valida el código OTP en servidor y marca la sesión como verificada. */
export async function completeChallengeAction(
  _prevState: ChallengeActionState,
  formData: FormData,
): Promise<ChallengeActionState> {
  const session = await auth();
  const userId = session?.user?.id;

  if (typeof userId !== "string") {
    return { success: false, message: "SESSION_NOT_FOUND" };
  }

  const parsed = OneTimePasswordSchema.safeParse({
    code: formData.get("code"),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      message: isValidationMessageCode(firstIssue?.message)
        ? firstIssue.message
        : "INVALID_CODE",
    };
  }

  try {
    const result = await completeChallenge(userId, parsed.data.code);

    return {
      success: result.status === "SUCCESS",
      message: result.status === "SUCCESS" ? "SUCCESS" : result.status,
    };
  } catch (error) {
    console.error("[auth] completeChallengeAction failed", error);
    return { success: false, message: "ERROR" };
  }
}
