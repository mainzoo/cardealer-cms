import "server-only";

import { UserRole } from "@prisma/client";
import { auth } from "@/auth";

/** Actor autenticado con 2FA completado. */
export interface AuthenticatedActor {
  userId: string;
  email: string | null;
  /** `null` si la sesión no trae un rol reconocido. */
  role: UserRole | null;
}

/**
 * Resultado de autorización:
 * - `UNAUTHENTICATED`: no hay sesión.
 * - `PENDING_2FA`: hay sesión pero el reto OTP no se completó.
 * - `FORBIDDEN`: sesión verificada sin rol administrativo.
 * - `AUTHENTICATED`: sesión verificada con rol `ADMIN`.
 */
export type AuthorizationResult =
  | { status: "AUTHENTICATED"; actor: AuthenticatedActor }
  | { status: "UNAUTHENTICATED" }
  | { status: "PENDING_2FA" }
  | { status: "FORBIDDEN" };

type SessionState =
  | { status: "AUTHENTICATED"; actor: AuthenticatedActor }
  | { status: "UNAUTHENTICATED" }
  | { status: "PENDING_2FA" };

const ADMIN_ROLES: readonly UserRole[] = [UserRole.ADMIN];

function resolveRole(value: UserRole | undefined): UserRole | null {
  return value !== undefined && ADMIN_ROLES.includes(value) ? value : null;
}

async function getSessionState(): Promise<SessionState> {
  const session = await auth();

  if (!session?.user || typeof session.user.id !== "string") {
    return { status: "UNAUTHENTICATED" };
  }

  if (session.user.require2fa !== false) {
    return { status: "PENDING_2FA" };
  }

  return {
    status: "AUTHENTICATED",
    actor: {
      userId: session.user.id,
      email: typeof session.user.email === "string" ? session.user.email : null,
      role: resolveRole(session.user.role),
    },
  };
}

/**
 * Estado completo de autorización, para guardas que necesitan distinguir
 * «sin sesión», «2FA pendiente» y «rol insuficiente».
 */
export async function getAuthorization(): Promise<AuthorizationResult> {
  const state = await getSessionState();

  if (state.status !== "AUTHENTICATED") {
    return state;
  }

  return state.actor.role === UserRole.ADMIN
    ? state
    : { status: "FORBIDDEN" };
}

/** Sesión válida con 2FA completado, sin exigir rol administrativo. */
export async function requireAuthenticatedSession(): Promise<AuthenticatedActor | null> {
  const state = await getSessionState();

  return state.status === "AUTHENTICATED" ? state.actor : null;
}

/** Sesión válida con 2FA completado **y** rol `ADMIN`. */
export async function requireAdminSession(): Promise<AuthenticatedActor | null> {
  const authorization = await getAuthorization();

  return authorization.status === "AUTHENTICATED" ? authorization.actor : null;
}
