"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { signOut } from "@/auth";
import {
  updateUserEmailSchema,
  updateUserPasswordSchema,
} from "@/app/schemas/user-account.schema";
import { routes } from "@/config/routes";
import { getPathname, redirect } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import { bcryptPasswordCompare, bcryptPasswordHash } from "@/lib/bcrypt";
import { normalizeEmail } from "@/lib/normalize-email";
import { prisma } from "@/lib/prisma";
import { isUserEmailConflict } from "@/lib/users/user-email-conflict";

export type UserAccountMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "EMAIL_REQUIRED"
  | "INVALID_EMAIL"
  | "CURRENT_PASSWORD_REQUIRED"
  | "INVALID_CURRENT_PASSWORD"
  | "PASSWORD_POLICY"
  | "PASSWORD_MISMATCH"
  | "DUPLICATE_EMAIL"
  | "NOT_FOUND"
  | "ERROR";

export interface UserAccountActionState {
  success: boolean;
  message: UserAccountMessageCode;
}

function fail(message: UserAccountMessageCode): UserAccountActionState {
  return { success: false, message };
}

type AuthorizationOutcome =
  | { ok: true; userId: string }
  | { ok: false; message: UserAccountMessageCode };

/**
 * La identidad siempre sale de la sesión verificada en servidor; nunca de un
 * `userId` enviado por el cliente.
 */
async function requireAdminActor(): Promise<AuthorizationOutcome> {
  const authorization = await getAuthorization();

  if (authorization.status === "AUTHENTICATED") {
    return { ok: true, userId: authorization.actor.userId };
  }

  return {
    ok: false,
    message:
      authorization.status === "FORBIDDEN" ? "FORBIDDEN" : "UNAUTHORIZED",
  };
}

function resolveLocale(value: FormDataEntryValue | null): Locale {
  return typeof value === "string" && routing.locales.includes(value as Locale)
    ? (value as Locale)
    : routing.defaultLocale;
}

function readText(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

const VALIDATION_MESSAGE_CODES = [
  "EMAIL_REQUIRED",
  "INVALID_EMAIL",
  "CURRENT_PASSWORD_REQUIRED",
  "INVALID_INPUT",
  "PASSWORD_POLICY",
  "PASSWORD_MISMATCH",
] as const satisfies readonly UserAccountMessageCode[];

type ValidationMessageCode = (typeof VALIDATION_MESSAGE_CODES)[number];

function isValidationMessageCode(
  value: string,
): value is ValidationMessageCode {
  return VALIDATION_MESSAGE_CODES.some((code) => code === value);
}

function readValidationMessage(
  issues: readonly { message: string }[],
): UserAccountMessageCode {
  const firstIssue = issues[0];

  return firstIssue !== undefined && isValidationMessageCode(firstIssue.message)
    ? firstIssue.message
    : "INVALID_INPUT";
}

function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  );
}

/**
 * Revalida la cuenta y el layout administrativo en ambos idiomas: el email del
 * sidebar proviene del layout y debe reflejar el cambio de inmediato.
 */
function revalidateAccountPaths(): void {
  for (const locale of routing.locales) {
    const accountPath = getPathname({ href: routes.admin.account, locale });
    revalidatePath(accountPath);
    revalidatePath(accountPath, "layout");
  }
}

/**
 * Cambia el email del administrador autenticado.
 *
 * Exige la contraseña actual, normaliza el email con `normalizeEmail`,
 * comprueba la unicidad excluyendo el propio usuario y traduce exclusivamente
 * los `P2002` de `users.email`.
 */
export async function updateUserEmailAction(
  formData: FormData,
): Promise<UserAccountActionState> {
  const actor = await requireAdminActor();
  if (!actor.ok) return fail(actor.message);

  const parsed = updateUserEmailSchema.safeParse({
    email: readText(formData.get("email")),
    currentPassword: readText(formData.get("currentPassword")),
  });
  if (!parsed.success) return fail(readValidationMessage(parsed.error.issues));

  const { email, currentPassword } = parsed.data;

  try {
    const user = await prisma.user.findUnique({
      where: { id: actor.userId },
      // Solo para comparar en servidor: nunca se devuelve ni se registra.
      select: { id: true, email: true, hashPassword: true },
    });

    if (!user) return fail("NOT_FOUND");

    const passwordMatches = await bcryptPasswordCompare(
      currentPassword,
      user.hashPassword,
    );
    if (!passwordMatches) return fail("INVALID_CURRENT_PASSWORD");

    if (normalizeEmail(user.email) === email) {
      return { success: true, message: "SUCCESS" };
    }

    const conflict = await prisma.user.findFirst({
      where: {
        id: { not: user.id },
        email: { equals: email, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (conflict) return fail("DUPLICATE_EMAIL");

    await prisma.user.update({
      where: { id: user.id },
      data: { email },
      select: { id: true },
    });

    revalidateAccountPaths();
    return { success: true, message: "SUCCESS" };
  } catch (error) {
    if (isRecordNotFound(error)) return fail("NOT_FOUND");
    if (isUserEmailConflict(error)) return fail("DUPLICATE_EMAIL");

    console.error(
      "[account] updateUserEmailAction failed",
      error instanceof Prisma.PrismaClientKnownRequestError
        ? error.code
        : "unexpected",
    );
    return fail("ERROR");
  }
}


/**
 * Cambia la contraseña del administrador autenticado.
 *
 * Tras verificar la contraseña actual, actualiza el hash y revoca todas las
 * filas de `Session` en la misma transacción. Después cierra la sesión actual
 * y exige un nuevo inicio de sesión (con nuevo reto 2FA).
 */
export async function updateUserPasswordAction(
  formData: FormData,
): Promise<UserAccountActionState> {
  const actor = await requireAdminActor();
  if (!actor.ok) return fail(actor.message);

  const parsed = updateUserPasswordSchema.safeParse({
    currentPassword: readText(formData.get("currentPassword")),
    newPassword: readText(formData.get("newPassword")),
    confirmPassword: readText(formData.get("confirmPassword")),
  });
  if (!parsed.success) return fail(readValidationMessage(parsed.error.issues));

  const { currentPassword, newPassword } = parsed.data;

  try {
    const user = await prisma.user.findUnique({
      where: { id: actor.userId },
      // Solo para comparar en servidor: nunca se devuelve ni se registra.
      select: { id: true, hashPassword: true },
    });

    if (!user) return fail("NOT_FOUND");

    const passwordMatches = await bcryptPasswordCompare(
      currentPassword,
      user.hashPassword,
    );
    if (!passwordMatches) return fail("INVALID_CURRENT_PASSWORD");

    const hashPassword = await bcryptPasswordHash(newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { hashPassword },
        select: { id: true },
      });

      await tx.session.deleteMany({ where: { userId: user.id } });
    });
  } catch (error) {
    if (isRecordNotFound(error)) return fail("NOT_FOUND");

    // No se registra el error completo: la invocación de Prisma podría incluir
    // el nuevo hash en el mensaje.
    console.error(
      "[account] updateUserPasswordAction failed",
      error instanceof Prisma.PrismaClientKnownRequestError
        ? error.code
        : "unexpected",
    );
    return fail("ERROR");
  }

  // Fuera de la transacción: el cierre de la sesión actual limpia la cookie y
  // la fila ya fue revocada junto con el resto de sesiones.
  try {
    await signOut({ redirect: false });
  } catch (error) {
    console.error("[account] Failed to close the current session", error);
  }

  redirect({ href: routes.signIn, locale: resolveLocale(formData.get("locale")) });
  return { success: true, message: "SUCCESS" };
}

