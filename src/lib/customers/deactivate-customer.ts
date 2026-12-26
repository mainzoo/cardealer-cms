import {
  ClassifiedStatus,
  CustomerStatus,
  LifecycleActorType,
  Prisma,
  ReservationStatus,
} from "@prisma/client";

export const CUSTOMER_DEACTIVATED_REASON = "CUSTOMER_DEACTIVATED";

export type DeactivateCustomerResult =
  | { status: "SUCCESS"; cancelledReservations: number }
  | {
      status: "NOT_FOUND" | "CONFLICT" | "SOLD_RESERVATION_CONFLICT";
    };

/**
 * Conflicto de compare-and-set al cancelar una reserva. Se lanza para forzar
 * el rollback completo: nunca se confirma una desactivación parcial.
 */
export class ReservationCasConflictError extends Error {
  constructor() {
    super("RESERVATION_CAS_CONFLICT");
    this.name = "ReservationCasConflictError";
  }
}

interface DeactivateCustomerParams {
  customerId: number;
  actorId: string;
  correlationId: string;
  changedAt: Date;
}

/**
 * Desactiva un cliente y reconcilia sus reservas abiertas dentro de la
 * transacción recibida.
 *
 * - Solo se consideran abiertas `PENDING` y `CONFIRMED`.
 * - Si alguna reserva abierta apunta a un vehículo `SOLD`, no se escribe nada.
 * - Si el cliente ya está `INACTIVE`, se reconcilian igualmente sus reservas
 *   abiertas (no se omite silenciosamente).
 * - Cada cancelación usa compare-and-set y escribe su evento en
 *   `reservation_lifecycle` con el mismo `correlationId`.
 */
export async function deactivateCustomer(
  tx: Prisma.TransactionClient,
  params: DeactivateCustomerParams,
): Promise<DeactivateCustomerResult> {
  const current = await tx.customer.findUnique({
    where: { id: params.customerId },
    select: { status: true },
  });

  if (!current) {
    return { status: "NOT_FOUND" };
  }

  const openReservations = await tx.reservation.findMany({
    where: {
      customerId: params.customerId,
      status: {
        in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED],
      },
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      status: true,
      classified: { select: { status: true } },
    },
  });

  if (
    openReservations.some(
      (reservation) =>
        reservation.classified.status === ClassifiedStatus.SOLD,
    )
  ) {
    return { status: "SOLD_RESERVATION_CONFLICT" };
  }

  // Si ya está INACTIVE, no se reescribe el cliente; se reconcilian sus
  // reservas abiertas. Si está ACTIVE, el CAS exige que siga ACTIVE.
  if (current.status !== CustomerStatus.INACTIVE) {
    const deactivated = await tx.customer.updateMany({
      where: {
        id: params.customerId,
        status: CustomerStatus.ACTIVE,
      },
      data: { status: CustomerStatus.INACTIVE },
    });

    if (deactivated.count !== 1) {
      return { status: "CONFLICT" };
    }
  }

  for (const reservation of openReservations) {
    const cancelled = await tx.reservation.updateMany({
      where: { id: reservation.id, status: reservation.status },
      data: { status: ReservationStatus.CANCELLED },
    });

    if (cancelled.count !== 1) {
      throw new ReservationCasConflictError();
    }

    await tx.reservationLifeCycle.create({
      data: {
        reservationId: reservation.id,
        oldStatus: reservation.status,
        newStatus: ReservationStatus.CANCELLED,
        actorType: LifecycleActorType.ADMIN,
        actorId: params.actorId,
        reason: CUSTOMER_DEACTIVATED_REASON,
        correlationId: params.correlationId,
        changedAt: params.changedAt,
      },
    });
  }

  return {
    status: "SUCCESS",
    cancelledReservations: openReservations.length,
  };
}
