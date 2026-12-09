"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { signInSchema } from "@/app/schemas/auth.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

export type SignInMessageCode =
  | "EMAIL_REQUIRED"
  | "INVALID_EMAIL"
  | "PASSWORD_REQUIRED"
  | "INVALID_PASSWORD"
  | "INVALID_INPUT"
  | "INVALID_CREDENTIALS"
  | "ERROR";

export interface SignInActionState {
  success: boolean;
  message: SignInMessageCode | "";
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

  try {
    // `redirect: false` evita que una redirección exitosa de Next.js acabe en
    // el `catch`; la navegación la hace el cliente con el router localizado.
    await signIn("credentials", {
      email,
      password,
      redirect: false,
      redirectTo,
    });

    return { success: true, message: "" };
  } catch (error) {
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
