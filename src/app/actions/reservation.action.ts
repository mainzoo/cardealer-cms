"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { LifecycleActorType, Prisma } from "@prisma/client";
import {
  parseUtcLocalDateTime,
  rescheduleReservationSchema,
  updateReservationStatusSchema,
} from "@/app/schemas/reservation.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";

export type ReservationMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "CONFLICT"
  | "ERROR";

export interface ReservationActionState {
  success: boolean;
  message: ReservationMessageCode;
}

function fail(message: ReservationMessageCode): ReservationActionState {
  return { success: false, message };
}

/**
 * Traduce errores conocidos de Prisma sin filtrar detalles internos.
 * - P2025: el registro desapareció entre la lectura y la escritura.
 * - P2002/P2003: conflicto de unicidad o de integridad referencial.
 * - P2034: conflicto de transacción (deadlock o fallo de serialización).
 */
function knownMutationError(error: unknown): ReservationMessageCode | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return null;
  }

  switch (error.code) {
    case "P2025":
      return "NOT_FOUND";
    case "P2002":
    case "P2003":
    case "P2034":
      return "CONFLICT";
    default:
      return null;
  }
}

function readNumber(value: FormDataEntryValue | null): number {
  if (typeof value !== "string" || value.trim() === "") {
    return Number.NaN;
  }

  return Number(value);
}

function readOptionalText(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string") return undefined;

  const trimmed = value.trim();

  return trimmed === "" ? undefined : trimmed;
}

/** Revalida las tres vistas administrativas afectadas, en ambos locales. */
function revalidateReservationPaths(): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.reservations, locale }));
    revalidatePath(getPathname({ href: routes.admin.customers, locale }));
    revalidatePath(getPathname({ href: routes.admin.dashboard, locale }));
  }
}

/**
 * Autorización de las mutaciones de reservas: sesión activa, 2FA completado y
 * rol `ADMIN`. Las Server Actions se pueden invocar sin pasar por el layout
 * administrativo, por eso repiten la comprobación.
 */
async function requireAdminActor(): Promise<
  { status: "OK"; actorId: string } | { status: "UNAUTHORIZED" | "FORBIDDEN" }
> {
  const authorization = await getAuthorization();

  if (authorization.status === "AUTHENTICATED") {
    return { status: "OK", actorId: authorization.actor.userId };
  }

  return {
    status: authorization.status === "FORBIDDEN" ? "FORBIDDEN" : "UNAUTHORIZED",
  };
}

/**
 * Cambia el estado de una reserva y registra el evento en
 * `reservation_lifecycle` dentro de la misma transacción.
 *
 * Es idempotente: si el estado destino coincide con el actual no se escribe
 * ningún evento. La escritura usa compare-and-set sobre el estado leído para
 * no sobrescribir un cambio concurrente.
 */
export async function updateReservationStatusAction(
  formData: FormData,
): Promise<ReservationActionState> {
  const actor = await requireAdminActor();

  if (actor.status !== "OK") {
    return fail(actor.status);
  }

  const parsed = updateReservationStatusSchema.safeParse({
    id: readNumber(formData.get("id")),
    status: formData.get("status"),
    reason: readOptionalText(formData.get("reason")),
  });

  if (!parsed.success) {
    return fail("INVALID_INPUT");
  }

  const { id, status, reason } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.reservation.findUnique({
        where: { id },
        select: { status: true },
      });

      if (!current) {
        return { success: false, message: "NOT_FOUND" } as const;
      }

      // Mismo estado ⇒ éxito sin evento de auditoría redundante.
      if (current.status === status) {
        return { success: true, message: "SUCCESS" } as const;
      }

      const updated = await tx.reservation.updateMany({
        where: { id, status: current.status },
        data: { status },
      });

      if (updated.count !== 1) {
        const stillExists = await tx.reservation.findUnique({
          where: { id },
          select: { id: true },
        });

        return stillExists
          ? ({ success: false, message: "CONFLICT" } as const)
          : ({ success: false, message: "NOT_FOUND" } as const);
      }

      await tx.reservationLifeCycle.create({
        data: {
          reservationId: id,
          oldStatus: current.status,
          newStatus: status,
          actorType: LifecycleActorType.ADMIN,
          actorId: actor.actorId,
          reason: reason ?? null,
          correlationId: randomUUID(),
          changedAt: new Date(),
        },
      });

      return { success: true, message: "SUCCESS" } as const;
    });

    if (result.success) {
      revalidateReservationPaths();
    }

    return { success: result.success, message: result.message };
  } catch (error) {
    const knownError = knownMutationError(error);

    if (knownError !== null) {
      return fail(knownError);
    }

    console.error("[reservations] updateReservationStatusAction failed", error);
    return fail("ERROR");
  }
}

/**
 * Reprograma `scheduledAt` (UTC) y conserva el cambio en
 * `reservation_lifecycle` con `oldScheduledAt`/`newScheduledAt`. El estado de la
 * reserva no cambia, pero el evento registra el estado vigente en ambos lados
 * porque `newStatus` es obligatorio en el modelo.
 */
export async function rescheduleReservationAction(
  formData: FormData,
): Promise<ReservationActionState> {
  const actor = await requireAdminActor();

  if (actor.status !== "OK") {
    return fail(actor.status);
  }

  const parsed = rescheduleReservationSchema.safeParse({
    id: readNumber(formData.get("id")),
    scheduledAt: formData.get("scheduledAt"),
    reason: readOptionalText(formData.get("reason")),
  });

  if (!parsed.success) {
    return fail("INVALID_INPUT");
  }

  const { id, reason } = parsed.data;
  const newScheduledAt = parseUtcLocalDateTime(parsed.data.scheduledAt);

  if (newScheduledAt === null) {
    return fail("INVALID_INPUT");
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.reservation.findUnique({
        where: { id },
        select: { status: true, scheduledAt: true },
      });

      if (!current) {
        return { success: false, message: "NOT_FOUND" } as const;
      }

      // Mismo instante ⇒ éxito sin evento redundante.
      if (current.scheduledAt.getTime() === newScheduledAt.getTime()) {
        return { success: true, message: "SUCCESS" } as const;
      }

      const updated = await tx.reservation.updateMany({
        where: { id, scheduledAt: current.scheduledAt },
        data: { scheduledAt: newScheduledAt },
      });

      if (updated.count !== 1) {
        const stillExists = await tx.reservation.findUnique({
          where: { id },
          select: { id: true },
        });

        return stillExists
          ? ({ success: false, message: "CONFLICT" } as const)
          : ({ success: false, message: "NOT_FOUND" } as const);
      }

      await tx.reservationLifeCycle.create({
        data: {
          reservationId: id,
          oldStatus: current.status,
          newStatus: current.status,
          oldScheduledAt: current.scheduledAt,
          newScheduledAt,
          actorType: LifecycleActorType.ADMIN,
          actorId: actor.actorId,
          reason: reason ?? null,
          correlationId: randomUUID(),
          changedAt: new Date(),
        },
      });

      return { success: true, message: "SUCCESS" } as const;
    });

    if (result.success) {
      revalidateReservationPaths();
    }

    return { success: result.success, message: result.message };
  } catch (error) {
    const knownError = knownMutationError(error);

    if (knownError !== null) {
      return fail(knownError);
    }

    console.error("[reservations] rescheduleReservationAction failed", error);
    return fail("ERROR");
  }
}
