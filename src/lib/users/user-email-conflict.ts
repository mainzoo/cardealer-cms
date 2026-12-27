import { Prisma } from "@prisma/client";

function readUniqueTargets(
  error: Prisma.PrismaClientKnownRequestError,
): string[] {
  const targets: string[] = [];
  const meta = error.meta as Record<string, unknown> | undefined;
  const target = meta?.target;

  if (Array.isArray(target)) {
    targets.push(target.join(","));
  } else if (typeof target === "string") {
    targets.push(target);
  }

  // Prisma 7 + driver adapter: el índice llega anidado, no en `meta.target`.
  const driverAdapterError = meta?.driverAdapterError as
    | {
        cause?: {
          constraint?: { index?: unknown };
        };
      }
    | undefined;
  const index = driverAdapterError?.cause?.constraint?.index;

  if (typeof index === "string") {
    targets.push(index);
  }

  targets.push(error.message);

  return targets;
}

/**
 * Targets de unicidad que representan el email del usuario administrativo.
 * La comparación es por token exacto para no traducir restricciones ajenas.
 */
const USER_EMAIL_UNIQUE_TARGETS: ReadonlySet<string> = new Set([
  "email",
  "users_email_key",
]);

/**
 * Detecta únicamente conflictos `P2002` cuyo target sea `users.email` /
 * `users_email_key`. Cualquier otro error de unicidad devuelve `false`.
 */
export function isUserEmailConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }

  if (error.code !== "P2002") {
    return false;
  }

  return readUniqueTargets(error).some((value) =>
    value
      .toLowerCase()
      .split(/[^a-z0-9_]+/)
      .filter(Boolean)
      .some((token) => USER_EMAIL_UNIQUE_TARGETS.has(token)),
  );
}
