"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { signInSchema } from "@/app/schemas/auth.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import {
  getClientIpKey,
  getEmailRateLimitKey,
  getPairRateLimitKey,
} from "@/lib/auth/request-ip";
import { isOtpDemoModeEnabled } from "@/lib/otp-demo";
import { issueChallenge } from "@/lib/otp";
import {
  captureUnexpectedError,
} from "@/lib/observability";
import {
  loginFailureLimiter,
  loginIpEmailLimiter,
  loginIpLimiter,
  RateLimitError,
  secondsUntil,
} from "@/lib/otp-rate-limit";
import { prisma } from "@/lib/prisma";

export type SignInMessageCode =
  | "EMAIL_REQUIRED"
  | "INVALID_EMAIL"
  | "PASSWORD_REQUIRED"
  | "INVALID_PASSWORD"
  | "INVALID_INPUT"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED"
  | "ERROR";

export interface SignInActionState {
  success: boolean;
  message: SignInMessageCode | "";
  /** Segundos de espera cuando el acceso queda limitado. */
  retryAfterSeconds?: number;
  /**
   * Código OTP en claro solo en modo demo local, para traspasarlo al reto a
   * través de `sessionStorage`. // TODO(remove-before-main): otp-demo-mode
   */
  demoOtpCode?: string;
}

const validationMessageCodes = [
  "EMAIL_REQUIRED",
  "INVALID_EMAIL",
  "PASSWORD_REQUIRED",
  "INVALID_PASSWORD",
] as const satisfies readonly SignInMessageCode[];

function isValidationMessageCode(
  value: string | undefined,
): value is (typeof validationMessageCodes)[number] {
  return validationMessageCodes.some((code) => code === value);
}

function rateLimited(retryAfterSeconds: number): SignInActionState {
  return {
    success: false,
    message: "RATE_LIMITED",
    retryAfterSeconds: Math.max(1, Math.ceil(retryAfterSeconds)),
  };
}

/** Reset del límite de fallos por email cuando Auth.js solo expone el código. */
async function readEmailRetryAfterSeconds(email: string): Promise<number> {
  try {
    const { reset } = await loginFailureLimiter.getRemaining(
      getEmailRateLimitKey(email),
    );

    return secondsUntil(reset);
  } catch {
    return 60;
  }
}

function resolveLocale(value: FormDataEntryValue | null): Locale {
  return typeof value === "string" && routing.locales.includes(value as Locale)
    ? (value as Locale)
    : routing.defaultLocale;
}

export async function signInAction(
  prevState: SignInActionState,
  formData: FormData,
): Promise<SignInActionState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      message: isValidationMessageCode(firstIssue?.message)
        ? firstIssue.message
        : "INVALID_INPUT",
    };
  }

  const { email, password } = parsed.data;
  const locale = resolveLocale(formData.get("locale"));
  const redirectTo = getPathname({ href: routes.challenge, locale });
  const emailKey = getEmailRateLimitKey(email);
  let ipKey: string;

  try {
    ipKey = await getClientIpKey();
  } catch (error) {
    const correlationId = captureUnexpectedError(error, {
      operation: "auth.sign-in.read-client-ip",
    });

    console.error("[auth] sign-in could not resolve the client IP", correlationId);
    return { success: false, message: "ERROR" };
  }

  const pairKey = getPairRateLimitKey(ipKey, emailKey);
  // Solo se rellena si el helper de demo está activo y el reto se emitió.
  let demoOtpCode: string | undefined;

  try {
    // Cuotas previas a autenticar: IP y par IP+email.
    const ipLimit = await loginIpLimiter.limit(ipKey);

    if (!ipLimit.success) {
      return rateLimited(secondsUntil(ipLimit.reset));
    }

    const emailRemaining = await loginFailureLimiter.getRemaining(emailKey);

    if (emailRemaining.remaining <= 0) {
      return rateLimited(secondsUntil(emailRemaining.reset));
    }

    const pairRemaining = await loginIpEmailLimiter.getRemaining(pairKey);

    if (pairRemaining.remaining <= 0) {
      return rateLimited(secondsUntil(pairRemaining.reset));
    }

    // `redirect: false` evita que una redirección exitosa de Next.js acabe en
    // el `catch`; la navegación la hace el cliente con el router localizado.
    await signIn("credentials", {
      email,
      password,
      redirect: false,
      redirectTo,
    });

    // La sesión híbrida ya existe con `require2fa: true` (ver `auth.config.ts`).
    // El reto se emite después del sign-in para disponer del `User.id` de
    // Prisma; el envío del correo es best-effort: si falla, la página de reto
    // permite reenviar el código.
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (user) {
      try {
        const challenge = await issueChallenge(user.id, email, locale, ipKey);

        if (challenge.status !== "SENT") {
          // La sesión ya existe: el reto puede reenviarse desde /auth/challenge,
          // donde se mostrará el tiempo de espera del límite.
          console.warn(
            "[auth] 2FA challenge not sent",
            challenge.status,
            challenge.retryAfterSeconds,
          );
        } else if (
          isOtpDemoModeEnabled() &&
          challenge.demoCode !== undefined
        ) {
          // TODO(remove-before-main): otp-demo-mode
          demoOtpCode = challenge.demoCode;
        }
      } catch (error) {
        const correlationId = captureUnexpectedError(error, {
          operation: "auth.sign-in.issue-challenge",
          tags: { stage: "issue-challenge" },
        });

        console.error(
          "[auth] sign-in could not issue the 2FA challenge",
          correlationId,
        );
      }
    }

    return {
      success: true,
      message: "",
      ...(demoOtpCode === undefined ? {} : { demoOtpCode }),
    };
  } catch (error) {
    if (error instanceof RateLimitError) {
      return rateLimited(error.retryAfterSeconds);
    }

    if (
      error instanceof CredentialsSignin &&
      error.code === "rate_limited"
    ) {
      return rateLimited(await readEmailRetryAfterSeconds(email));
    }

    if (error instanceof CredentialsSignin) {
      // Cada fallo de credenciales también consume la cuota IP+email.
      try {
        await loginIpEmailLimiter.limit(pairKey);
      } catch (limitError) {
        const correlationId = captureUnexpectedError(limitError, {
          operation: "auth.sign-in.consume-pair-quota",
        });

        console.error(
          "[auth] sign-in could not consume the IP+email quota",
          correlationId,
        );
      }

      return { success: false, message: "INVALID_CREDENTIALS" };
    }

    if (error instanceof AuthError) {
      const correlationId = captureUnexpectedError(error, {
        operation: "auth.sign-in.authorize",
        tags: { auth_error_type: error.type },
      });

      console.error("[auth] sign-in failed", error.type, correlationId);
      return { success: false, message: "ERROR" };
    }

    const correlationId = captureUnexpectedError(error, {
      operation: "auth.sign-in",
    });

    console.error("[auth] sign-in unexpected failure", correlationId);
    return { success: false, message: "ERROR" };
  }
}
