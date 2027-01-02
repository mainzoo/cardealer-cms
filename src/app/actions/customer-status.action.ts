"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { CustomerStatus, Prisma } from "@prisma/client";
import { updateCustomerStatusSchema } from "@/app/schemas/customer.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import {
  deactivateCustomer,
  ReservationCasConflictError,
} from "@/lib/customers/deactivate-customer";
import { prisma } from "@/lib/prisma";

const MAX_TRANSACTION_ATTEMPTS = 3;

export type CustomerStatusMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "CONFLICT"
  | "SOLD_RESERVATION_CONFLICT"
  | "ERROR";

export interface CustomerStatusActionState {
  success: boolean;
  message: CustomerStatusMessageCode;
  /** Reservas realmente canceladas al desactivar (solo en éxito). */
  cancelledReservations?: number;
}

function fail(message: CustomerStatusMessageCode): CustomerStatusActionState {
  return { success: false, message };
}

function isRetryableTransactionError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2034"
  );
}

/**
 * Traduce errores conocidos de Prisma sin filtrar detalles internos.
 * - P2025: el registro desapareció entre la lectura y la escritura.
 * - P2002/P2003: conflicto de unicidad o de integridad referencial.
 * - P2034: conflicto de transacción (deadlock o fallo de serialización).
 */
function knownMutationError(error: unknown): CustomerStatusMessageCode | null {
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

function revalidateCustomerPaths(): void {
  for (const locale of routing.locales) {
    revalidatePath(getPathname({ href: routes.admin.customers, locale }));
    revalidatePath(getPathname({ href: routes.admin.reservations, locale }));
    revalidatePath(getPathname({ href: routes.admin.dashboard, locale }));
  }
}

/**
 * Actualiza el estado de agenda de un cliente desde el listado administrativo.
 *
 * Al pasar a `INACTIVE`, la misma transacción cancela sus reservas abiertas
 * (`PENDING`/`CONFIRMED`) y escribe un evento ADMIN por reserva en
 * `reservation_lifecycle`, compartiendo `correlationId`. Si alguna reserva
 * abierta apunta a un vehículo `SOLD`, no se escribe nada.
 *
 * Si el cliente ya está `INACTIVE`, se reconcilian igualmente sus reservas
 * abiertas. Los estados terminales (`COMPLETED`, `CANCELLED`, `NO_SHOW`) no se
 * tocan y no se reabren al reactivar al cliente.
 */
export async function updateCustomerStatusAction(
  formData: FormData,
): Promise<CustomerStatusActionState> {
  const authorization = await getAuthorization();

  if (
    authorization.status === "UNAUTHENTICATED" ||
    authorization.status === "PENDING_2FA"
  ) {
    return fail("UNAUTHORIZED");
  }

  if (authorization.status === "FORBIDDEN") {
    return fail("FORBIDDEN");
  }

  const parsed = updateCustomerStatusSchema.safeParse({
    id: readNumber(formData.get("id")),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return fail("INVALID_INPUT");
  }

  const actorId = authorization.actor.userId;
  const correlationId = randomUUID();
  const changedAt = new Date();

  const runTransaction = async (): Promise<CustomerStatusActionState> =>
    prisma.$transaction(
      async (tx) => {
        const current = await tx.customer.findUnique({
          where: { id: parsed.data.id },
          select: { status: true },
        });

        if (!current) {
          return fail("NOT_FOUND");
        }

        if (parsed.data.status === CustomerStatus.INACTIVE) {
          const result = await deactivateCustomer(tx, {
            customerId: parsed.data.id,
            actorId,
            correlationId,
            changedAt,
          });

          switch (result.status) {
            case "NOT_FOUND":
              return fail("NOT_FOUND");
            case "CONFLICT":
              return fail("CONFLICT");
            case "SOLD_RESERVATION_CONFLICT":
              return fail("SOLD_RESERVATION_CONFLICT");
            case "SUCCESS":
              return {
                success: true,
                message: "SUCCESS",
                cancelledReservations: result.cancelledReservations,
              };
          }
        }

        // Rama ACTIVE: idempotente o CAS desde INACTIVE. No toca reservas.
        if (current.status === CustomerStatus.ACTIVE) {
          return { success: true, message: "SUCCESS" } as const;
        }

        const updated = await tx.customer.updateMany({
          where: { id: parsed.data.id, status: current.status },
          data: { status: CustomerStatus.ACTIVE },
        });

        if (updated.count !== 1) {
          const stillExists = await tx.customer.findUnique({
            where: { id: parsed.data.id },
            select: { id: true },
          });

          return stillExists ? fail("CONFLICT") : fail("NOT_FOUND");
        }

        return { success: true, message: "SUCCESS" } as const;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

  try {
    let result: CustomerStatusActionState | null = null;

    for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
      try {
        result = await runTransaction();
        break;
      } catch (error) {
        if (error instanceof ReservationCasConflictError) {
          return fail("CONFLICT");
        }

        if (
          isRetryableTransactionError(error) &&
          attempt < MAX_TRANSACTION_ATTEMPTS
        ) {
          continue;
        }

        throw error;
      }
    }

    if (result === null) {
      return fail("CONFLICT");
    }

    if (result.success) {
      revalidateCustomerPaths();
    }

    return result;
  } catch (error) {
    const knownError = knownMutationError(error);

    if (knownError !== null) {
      return fail(knownError);
    }

    console.error("[customers] updateCustomerStatusAction failed", error);
    return fail("ERROR");
  }
}
