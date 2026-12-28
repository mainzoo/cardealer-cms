"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { signInSchema } from "@/app/schemas/auth.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { isOtpDemoModeEnabled } from "@/lib/otp-demo";
import { issueChallenge } from "@/lib/otp";
import { RateLimitError } from "@/lib/otp-rate-limit";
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
  // Solo se rellena si el helper de demo está activo y el reto se emitió.
  let demoOtpCode: string | undefined;

  try {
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
        const challenge = await issueChallenge(user.id, email, locale);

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
        console.error("[auth] Failed to issue 2FA challenge", error);
      }
    }

    return {
      success: true,
      message: "",
      ...(demoOtpCode === undefined ? {} : { demoOtpCode }),
    };
  } catch (error) {
    if (error instanceof RateLimitError) {
      return { success: false, message: "RATE_LIMITED" };
    }

    if (
      error instanceof CredentialsSignin &&
      error.code === "rate_limited"
    ) {
      return { success: false, message: "RATE_LIMITED" };
    }

    if (error instanceof CredentialsSignin) {
      return { success: false, message: "INVALID_CREDENTIALS" };
    }

    if (error instanceof AuthError) {
      console.error("[auth] signInAction failed", error.type);
      return { success: false, message: "ERROR" };
    }

    console.error("[auth] signInAction unexpected error", error);
    return { success: false, message: "ERROR" };
  }
}
