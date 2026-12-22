"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  ClassifiedStatus,
  CustomerStatus,
  LifecycleActorType,
  Prisma,
  ReservationStatus,
} from "@prisma/client";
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
  | "CLASSIFIED_ALREADY_SOLD"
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
    revalidatePath(getPathname({ href: routes.admin.classifieds, locale }));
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

interface CloseSaleParams {
  reservationId: number;
  customerId: number;
  classifiedId: number;
  actorId: string;
  reason: string | undefined;
  correlationId: string;
  changedAt: Date;
}

/**
 * Conflicto detectado al cerrar la venta (vehículo ya vendido o cliente
 * modificado en paralelo). Se lanza dentro de la transacción para forzar el
 * rollback completo antes de mapearse a un código localizable.
 */
class SaleConflictError extends Error {
  constructor(readonly kind: "CLASSIFIED" | "CUSTOMER") {
    super(`SALE_CONFLICT_${kind}`);
    this.name = "SaleConflictError";
  }
}

/**
 * Cierre de venta atómico: el vehículo pasa a `SOLD`, el cliente a
 * `PURCHASED` (con evento propio si cambió) y las demás reservas activas del
 * mismo vehículo se cancelan. Todos los eventos comparten `correlationId`.
 *
 * Debe ejecutarse dentro de la transacción que marca la reserva como
 * `COMPLETED`; cualquier conflicto lanza y revierte el conjunto.
 */
async function closeSale(
  tx: Prisma.TransactionClient,
  params: CloseSaleParams,
): Promise<void> {
  const sold = await tx.classified.updateMany({
    where: {
      id: params.classifiedId,
      status: { not: ClassifiedStatus.SOLD },
    },
    data: { status: ClassifiedStatus.SOLD },
  });

  if (sold.count !== 1) {
    throw new SaleConflictError("CLASSIFIED");
  }

  const customer = await tx.customer.findUnique({
    where: { id: params.customerId },
    select: { status: true },
  });

  if (!customer) {
    throw new SaleConflictError("CUSTOMER");
  }

  // Un cliente ya comprado que cierra otra reserva deja un hito de compra
  // adicional. El estado no cambia, pero la operación queda auditada con la
  // misma correlación del cierre. No se toca `Customer`, así que los KPI de
  // compradores (reservas COMPLETED distintas) no se alteran.
  if (customer.status === CustomerStatus.PURCHASED) {
    await tx.customerLifeCycle.create({
      data: {
        customerId: params.customerId,
        oldStatus: CustomerStatus.PURCHASED,
        newStatus: CustomerStatus.PURCHASED,
        actorType: LifecycleActorType.ADMIN,
        actorId: params.actorId,
        source: "SALE_CLOSING",
        reason: "REPEAT_PURCHASE",
        correlationId: params.correlationId,
        changedAt: params.changedAt,
      },
    });
  } else {
    const updatedCustomer = await tx.customer.updateMany({
      where: { id: params.customerId, status: customer.status },
      data: { status: CustomerStatus.PURCHASED },
    });

    if (updatedCustomer.count !== 1) {
      throw new SaleConflictError("CUSTOMER");
    }

    await tx.customerLifeCycle.create({
      data: {
        customerId: params.customerId,
        oldStatus: customer.status,
        newStatus: CustomerStatus.PURCHASED,
        actorType: LifecycleActorType.ADMIN,
        actorId: params.actorId,
        source: "SALE_CLOSING",
        reason: params.reason ?? null,
        correlationId: params.correlationId,
        changedAt: params.changedAt,
      },
    });
  }

  const otherActive = await tx.reservation.findMany({
    where: {
      classifiedId: params.classifiedId,
      id: { not: params.reservationId },
      status: {
        in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED],
      },
    },
    select: { id: true, status: true },
  });

  for (const reservation of otherActive) {
    const cancelled = await tx.reservation.updateMany({
      where: { id: reservation.id, status: reservation.status },
      data: { status: ReservationStatus.CANCELLED },
    });

    // Otra operación ya la movió: no se duplica el evento.
    if (cancelled.count !== 1) continue;

    await tx.reservationLifeCycle.create({
      data: {
        reservationId: reservation.id,
        oldStatus: reservation.status,
        newStatus: ReservationStatus.CANCELLED,
        actorType: LifecycleActorType.ADMIN,
        actorId: params.actorId,
        reason: params.reason ?? null,
        correlationId: params.correlationId,
        changedAt: params.changedAt,
      },
    });
  }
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
        select: { status: true, customerId: true, classifiedId: true },
      });

      if (!current) {
        return { success: false, message: "NOT_FOUND" } as const;
      }

      // Mismo estado ⇒ éxito sin evento de auditoría redundante.
      if (current.status === status) {
        return { success: true, message: "SUCCESS" } as const;
      }

      const correlationId = randomUUID();
      const changedAt = new Date();

      // Cierre de venta: se valida el vehículo antes de escribir nada.
      if (status === "COMPLETED") {
        const classified = await tx.classified.findUnique({
          where: { id: current.classifiedId },
          select: { status: true },
        });

        if (!classified) {
          return { success: false, message: "NOT_FOUND" } as const;
        }

        if (classified.status === ClassifiedStatus.SOLD) {
          return {
            success: false,
            message: "CLASSIFIED_ALREADY_SOLD",
          } as const;
        }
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
          correlationId,
          changedAt,
        },
      });

      if (status === "COMPLETED") {
        await closeSale(tx, {
          reservationId: id,
          customerId: current.customerId,
          classifiedId: current.classifiedId,
          actorId: actor.actorId,
          reason,
          correlationId,
          changedAt,
        });
      }

      return { success: true, message: "SUCCESS" } as const;
    });

    if (result.success) {
      revalidateReservationPaths();
    }

    return { success: result.success, message: result.message };
  } catch (error) {
    if (error instanceof SaleConflictError) {
      return fail(
        error.kind === "CLASSIFIED" ? "CLASSIFIED_ALREADY_SOLD" : "CONFLICT",
      );
    }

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
