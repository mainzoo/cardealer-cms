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
  type IssueChallengeStatus,
} from "@/lib/otp";
import { getClientIpKey } from "@/lib/auth/request-ip";
import { isOtpDemoModeEnabled } from "@/lib/otp-demo";
import { captureUnexpectedError } from "@/lib/observability";
import { routing, type Locale } from "@/i18n/routing";

export type ChallengeMessageCode =
  | ChallengeStatus
  | IssueChallengeStatus
  | OtpValidationCode
  | "RESENT"
  | "ERROR";

export interface ChallengeActionState {
  success: boolean;
  message: ChallengeMessageCode | "";
  /** Segundos de espera cuando se alcanza un límite. */
  retryAfterSeconds?: number;
  /**
   * Código OTP en claro solo en modo demo local al reenviar.
   * // TODO(remove-before-main): otp-demo-mode
   */
  demoOtpCode?: string;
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

  let ipKey: string;

  try {
    ipKey = await getClientIpKey();
  } catch (error) {
    const correlationId = captureUnexpectedError(error, {
      operation: "auth.challenge.read-client-ip",
    });

    console.error(
      "[auth] challenge could not resolve the client IP",
      correlationId,
    );
    return { success: false, message: "ERROR" };
  }

  try {
    const result = await issueChallenge(
      userId,
      email,
      resolveLocale(formData.get("locale")),
      ipKey,
    );

    if (result.status !== "SENT") {
      return {
        success: false,
        message: result.status,
        ...(result.retryAfterSeconds === undefined
          ? {}
          : { retryAfterSeconds: result.retryAfterSeconds }),
      };
    }

    return {
      success: true,
      message: "RESENT",
      ...(isOtpDemoModeEnabled() && result.demoCode !== undefined
        ? { demoOtpCode: result.demoCode }
        : {}),
    };
  } catch (error) {
    const correlationId = captureUnexpectedError(error, {
      operation: "auth.challenge.resend",
      tags: { stage: "issue-challenge" },
    });

    console.error("[auth] challenge resend failed", correlationId);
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
    const result = await completeChallenge(
      userId,
      parsed.data.code,
      await getClientIpKey(),
    );

    return {
      success: result.status === "SUCCESS",
      message: result.status,
      ...(result.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: result.retryAfterSeconds }),
    };
  } catch (error) {
    const correlationId = captureUnexpectedError(error, {
      operation: "auth.challenge.complete",
      tags: { stage: "verify-challenge" },
    });

    console.error("[auth] challenge verification failed", correlationId);
    return { success: false, message: "ERROR" };
  }
}
