"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { updateCustomerStatusSchema } from "@/app/schemas/customer.schema";
import { routes } from "@/config/routes";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getAuthorization } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";

export type CustomerStatusMessageCode =
  | "SUCCESS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "CONFLICT"
  | "ERROR";

export interface CustomerStatusActionState {
  success: boolean;
  message: CustomerStatusMessageCode;
}

function fail(message: CustomerStatusMessageCode): CustomerStatusActionState {
  return { success: false, message };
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
    revalidatePath(getPathname({ href: routes.admin.dashboard, locale }));
  }
}

/**
 * Actualiza el estado de agenda de un cliente desde el listado administrativo.
 *
 * Invariantes de dominio:
 * - `ACTIVE`/`INACTIVE` describen solo si el cliente sigue en la agenda; no
 *   representan el resultado de una venta ni el estado de sus reservas.
 * - El cierre de venta vive en `ReservationStatus.COMPLETED`,
 *   `ClassifiedStatus.SOLD` y `reservation_lifecycle`; no se escribe aquí.
 *
 * El cambio se aplica con compare-and-set dentro de una transacción. No se
 * escribe auditoría de cliente: `customer_lifecycle` fue podado y el rastro de
 * ventas vive en `reservation_lifecycle`.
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

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.customer.findUnique({
        where: { id: parsed.data.id },
        select: { status: true },
      });

      if (!current) {
        return { success: false, message: "NOT_FOUND" } as const;
      }

      // Idempotencia: mismo estado ⇒ éxito sin escritura redundante.
      if (current.status === parsed.data.status) {
        return { success: true, message: "SUCCESS" } as const;
      }

      /*
       * Compare-and-set: solo se escribe si el estado sigue siendo el leído.
       * Si otra petición cambió el estado entre la lectura y la escritura,
       * `count` será 0 y se devuelve CONFLICT en lugar de sobrescribir a ciegas
       * (evita un feedback optimista que contradiga lo persistido).
       */
      const updated = await tx.customer.updateMany({
        where: { id: parsed.data.id, status: current.status },
        data: { status: parsed.data.status },
      });

      if (updated.count !== 1) {
        const stillExists = await tx.customer.findUnique({
          where: { id: parsed.data.id },
          select: { id: true },
        });

        return stillExists
          ? ({ success: false, message: "CONFLICT" } as const)
          : ({ success: false, message: "NOT_FOUND" } as const);
      }

      return { success: true, message: "SUCCESS" } as const;
    });

    if (result.success) {
      revalidateCustomerPaths();
    }

    return { success: result.success, message: result.message };
  } catch (error) {
    const knownError = knownMutationError(error);

    if (knownError !== null) {
      return fail(knownError);
    }

    console.error("[customers] updateCustomerStatusAction failed", error);
    return fail("ERROR");
  }
}
